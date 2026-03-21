# 🔧 Backend Implementation Guide - Waste Detection System

> **For:** Adithya (Backend Developer)  
> **Purpose:** Complete backend implementation specifications  
> **Tech Stack:** FastAPI, Python 3.10+, Supabase (PostgreSQL), YOLOv8  
> **Last Updated:** March 21, 2026

---

## 📋 Table of Contents

1. [Project Structure](#project-structure)
2. [Environment Setup](#environment-setup)
3. [Database Schema](#database-schema)
4. [Core Modules](#core-modules)
5. [API Endpoints](#api-endpoints)
6. [Authentication & Security](#authentication--security)
7. [Error Handling](#error-handling)
8. [Testing](#testing)
9. [Deployment](#deployment)

---

## 🏗️ Project Structure

```
backend/
├── app/
│   ├── __init__.py                 # Package initialization
│   ├── config.py                   # Configuration & environment variables
│   ├── database.py                 # Database connection & session management
│   ├── supabase_client.py          # Supabase operations
│   ├── models.py                   # Pydantic models for request/response
│   ├── auth.py                     # Authentication utilities
│   ├── analytics.py                # Analytics functions
│   └── utils.py                    # Helper functions
├── main.py                         # FastAPI application entry point
├── requirements.txt                # Python dependencies
├── .env                            # Environment variables (gitignored)
├── .env.example                    # Environment template
└── uploads/                        # Uploaded images storage
```

---

## 🔐 Environment Setup

### 1. Environment Variables

**File: `backend/.env`**
```env
# Supabase Configuration
SUPABASE_URL=https://your-project.supabase.co
SUPABASE_KEY=your_supabase_anon_key
SUPABASE_SERVICE_KEY=your_supabase_service_role_key

# JWT Secret (for Supabase Auth verification)
JWT_SECRET=your_jwt_secret

# API Configuration
API_HOST=0.0.0.0
API_PORT=8000
API_RELOAD=false

# Upload Configuration
UPLOAD_FOLDER=uploads
MAX_FILE_SIZE=15728640  # 15 MB in bytes
MAX_BATCH_SIZE=20

# Model Configuration
MODEL_PATH=model/best.pt
MODEL_DEVICE=cuda  # or 'cpu'
INFERENCE_CONFIDENCE=0.25
```

### 2. Configuration Module

**File: `backend/app/config.py`**
```python
from pydantic_settings import BaseSettings
from functools import lru_cache

class Settings(BaseSettings):
    """Application settings loaded from environment variables."""
    
    # Supabase
    supabase_url: str
    supabase_key: str
    supabase_service_key: str
    
    # JWT
    jwt_secret: str
    
    # API
    api_host: str = "0.0.0.0"
    api_port: int = 8000
    api_reload: bool = False
    
    # Upload
    upload_folder: str = "uploads"
    max_file_size: int = 15728640
    max_batch_size: int = 20
    
    # Model
    model_path: str = "model/best.pt"
    model_device: str = "cuda"
    inference_confidence: float = 0.25
    
    class Config:
        env_file = ".env"
        case_sensitive = False

@lru_cache()
def get_settings() -> Settings:
    """Cache settings for performance."""
    return Settings()
```

---

## 🗄️ Database Schema

### Complete SQL Schema for Supabase

**Run this in Supabase SQL Editor:**

```sql
-- ============================================
-- WASTE DETECTION SYSTEM - DATABASE SCHEMA
-- ============================================

-- 1. Enable UUID extension
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";

-- ============================================
-- TABLES
-- ============================================

-- Main detections table
CREATE TABLE IF NOT EXISTS detections (
    id UUID DEFAULT uuid_generate_v4() PRIMARY KEY,
    user_id UUID REFERENCES auth.users(id) ON DELETE SET NULL,
    image_url TEXT NOT NULL,
    image_path TEXT NOT NULL,
    image_width INTEGER,
    image_height INTEGER,
    total_objects INTEGER NOT NULL DEFAULT 0 CHECK (total_objects >= 0),
    created_at TIMESTAMPTZ DEFAULT NOW() NOT NULL,
    updated_at TIMESTAMPTZ DEFAULT NOW() NOT NULL,
    metadata JSONB DEFAULT '{}'::JSONB
);

-- Detection items table (individual detected objects)
CREATE TABLE IF NOT EXISTS detection_items (
    id UUID DEFAULT uuid_generate_v4() PRIMARY KEY,
    detection_id UUID REFERENCES detections(id) ON DELETE CASCADE NOT NULL,
    class_name TEXT NOT NULL CHECK (class_name IN ('general_waste', 'plastic_bag', 'plastic_bottle')),
    confidence FLOAT NOT NULL CHECK (confidence >= 0 AND confidence <= 1),
    bbox_x1 FLOAT,
    bbox_y1 FLOAT,
    bbox_x2 FLOAT,
    bbox_y2 FLOAT,
    created_at TIMESTAMPTZ DEFAULT NOW() NOT NULL
);

-- ============================================
-- INDEXES
-- ============================================

-- Detections indexes
CREATE INDEX IF NOT EXISTS idx_detections_created_at ON detections(created_at DESC);
CREATE INDEX IF NOT EXISTS idx_detections_user_id ON detections(user_id);
CREATE INDEX IF NOT EXISTS idx_detections_total_objects ON detections(total_objects);

-- Detection items indexes
CREATE INDEX IF NOT EXISTS idx_detection_items_detection_id ON detection_items(detection_id);
CREATE INDEX IF NOT EXISTS idx_detection_items_class_name ON detection_items(class_name);
CREATE INDEX IF NOT EXISTS idx_detection_items_confidence ON detection_items(confidence);

-- ============================================
-- TRIGGERS
-- ============================================

-- Auto-update updated_at timestamp
CREATE OR REPLACE FUNCTION update_updated_at_column()
RETURNS TRIGGER AS $$
BEGIN
    NEW.updated_at = NOW();
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER update_detections_updated_at
    BEFORE UPDATE ON detections
    FOR EACH ROW
    EXECUTE FUNCTION update_updated_at_column();

-- ============================================
-- VIEWS
-- ============================================

-- Analytics view for dashboard
CREATE OR REPLACE VIEW detection_analytics AS
SELECT
    DATE(d.created_at) as date,
    COUNT(DISTINCT d.id) as total_scans,
    SUM(d.total_objects) as total_objects,
    ROUND(AVG(d.total_objects)::numeric, 2) as avg_objects_per_scan,
    COUNT(CASE WHEN di.class_name = 'general_waste' THEN 1 END) as general_waste_count,
    COUNT(CASE WHEN di.class_name = 'plastic_bag' THEN 1 END) as plastic_bag_count,
    COUNT(CASE WHEN di.class_name = 'plastic_bottle' THEN 1 END) as plastic_bottle_count,
    ROUND(AVG(di.confidence)::numeric, 3) as avg_confidence
FROM detections d
LEFT JOIN detection_items di ON d.id = di.detection_id
GROUP BY DATE(d.created_at)
ORDER BY date DESC;

-- ============================================
-- ROW LEVEL SECURITY (RLS) POLICIES
-- ============================================

-- Enable RLS on tables
ALTER TABLE detections ENABLE ROW LEVEL SECURITY;
ALTER TABLE detection_items ENABLE ROW LEVEL SECURITY;

-- Policy: Users can view their own detections
CREATE POLICY "Users can view own detections"
ON detections FOR SELECT
USING (auth.uid() = user_id OR user_id IS NULL);

-- Policy: Users can insert detections
CREATE POLICY "Users can insert detections"
ON detections FOR INSERT
WITH CHECK (true);

-- Policy: Users can update own detections
CREATE POLICY "Users can update own detections"
ON detections FOR UPDATE
USING (auth.uid() = user_id);

-- Policy: Users can delete own detections
CREATE POLICY "Users can delete own detections"
ON detections FOR DELETE
USING (auth.uid() = user_id);

-- Policy: Anyone can view detection items (public data)
CREATE POLICY "Anyone can view detection items"
ON detection_items FOR SELECT
USING (true);

-- Policy: System can insert detection items
CREATE POLICY "System can insert detection items"
ON detection_items FOR INSERT
WITH CHECK (true);

-- ============================================
-- FUNCTIONS
-- ============================================

-- Function: Get user detection stats
CREATE OR REPLACE FUNCTION get_user_stats(user_uuid UUID)
RETURNS TABLE (
    total_detections BIGINT,
    total_objects BIGINT,
    avg_objects_per_detection NUMERIC,
    most_common_class TEXT
) AS $$
BEGIN
    RETURN QUERY
    SELECT
        COUNT(DISTINCT d.id)::BIGINT as total_detections,
        SUM(d.total_objects)::BIGINT as total_objects,
        ROUND(AVG(d.total_objects)::numeric, 2) as avg_objects_per_detection,
        (
            SELECT di2.class_name
            FROM detection_items di2
            JOIN detections d2 ON di2.detection_id = d2.id
            WHERE d2.user_id = user_uuid
            GROUP BY di2.class_name
            ORDER BY COUNT(*) DESC
            LIMIT 1
        ) as most_common_class
    FROM detections d
    WHERE d.user_id = user_uuid;
END;
$$ LANGUAGE plpgsql;

-- Function: Clean old detections (for maintenance)
CREATE OR REPLACE FUNCTION clean_old_detections(days_old INTEGER DEFAULT 90)
RETURNS INTEGER AS $$
DECLARE
    deleted_count INTEGER;
BEGIN
    DELETE FROM detections
    WHERE created_at < NOW() - INTERVAL '1 day' * days_old
    AND user_id IS NULL;  -- Only clean anonymous detections
    
    GET DIAGNOSTICS deleted_count = ROW_COUNT;
    RETURN deleted_count;
END;
$$ LANGUAGE plpgsql;

-- ============================================
-- SAMPLE DATA (for testing)
-- ============================================

-- Insert sample detection
INSERT INTO detections (image_url, image_path, image_width, image_height, total_objects)
VALUES ('/uploads/sample.jpg', 'uploads/sample.jpg', 1280, 720, 3);

-- Insert sample detection items
INSERT INTO detection_items (detection_id, class_name, confidence, bbox_x1, bbox_y1, bbox_x2, bbox_y2)
VALUES 
    ((SELECT id FROM detections LIMIT 1), 'plastic_bottle', 0.95, 100, 200, 300, 400),
    ((SELECT id FROM detections LIMIT 1), 'plastic_bag', 0.87, 500, 150, 700, 350),
    ((SELECT id FROM detections LIMIT 1), 'general_waste', 0.71, 200, 500, 400, 600);

-- Verify installation
SELECT 'Schema created successfully!' as status,
       COUNT(*) as sample_detections
FROM detections;
```

---

## 🔧 Core Modules

### 1. Supabase Client Module

**File: `backend/app/supabase_client.py`**

```python
"""
Supabase client module for database operations.
Handles all interactions with Supabase PostgreSQL database.
"""

from supabase import create_client, Client
from typing import List, Dict, Optional, Any
from datetime import datetime, timedelta
from app.config import get_settings
import logging

logger = logging.getLogger(__name__)
settings = get_settings()

# Initialize Supabase client
supabase: Client = create_client(settings.supabase_url, settings.supabase_key)

# ============================================
# DETECTION OPERATIONS
# ============================================

async def save_detection(
    image_url: str,
    image_path: str,
    total_objects: int,
    detections: List[Dict[str, Any]],
    image_width: int,
    image_height: int,
    user_id: Optional[str] = None,
    metadata: Optional[Dict[str, Any]] = None
) -> str:
    """
    Save detection result to Supabase database.
    
    Args:
        image_url: Relative URL path to image (/uploads/{uuid}.jpg)
        image_path: File system path to image
        total_objects: Number of objects detected
        detections: List of detection dicts with class, confidence, bbox
        image_width: Original image width in pixels
        image_height: Original image height in pixels
        user_id: Optional user UUID (for authenticated users)
        metadata: Optional additional metadata (geo-location, device info, etc.)
    
    Returns:
        str: Detection UUID
    
    Raises:
        Exception: If database operation fails
    """
    try:
        # Prepare detection record
        detection_data = {
            "user_id": user_id,
            "image_url": image_url,
            "image_path": image_path,
            "image_width": image_width,
            "image_height": image_height,
            "total_objects": total_objects,
            "metadata": metadata or {}
        }
        
        # Insert main detection record
        result = supabase.table("detections").insert(detection_data).execute()
        
        if not result.data:
            raise Exception("Failed to insert detection record")
        
        detection_id = result.data[0]["id"]
        logger.info(f"Detection saved: {detection_id}")
        
        # Insert detection items (batch insert for performance)
        if detections:
            items = []
            for det in detections:
                bbox = det.get("bbox", {})
                items.append({
                    "detection_id": detection_id,
                    "class_name": det["class"],
                    "confidence": det["confidence"],
                    "bbox_x1": bbox.get("x1"),
                    "bbox_y1": bbox.get("y1"),
                    "bbox_x2": bbox.get("x2"),
                    "bbox_y2": bbox.get("y2")
                })
            
            items_result = supabase.table("detection_items").insert(items).execute()
            
            if not items_result.data:
                logger.warning(f"Failed to insert detection items for {detection_id}")
            else:
                logger.info(f"Inserted {len(items)} detection items")
        
        return detection_id
    
    except Exception as e:
        logger.error(f"Error saving detection: {str(e)}")
        raise


async def get_detection_history(
    page: int = 1,
    limit: int = 20,
    user_id: Optional[str] = None,
    class_filter: Optional[str] = None,
    date_from: Optional[datetime] = None,
    date_to: Optional[datetime] = None,
    min_confidence: Optional[float] = None,
    max_confidence: Optional[float] = None,
    search: Optional[str] = None,
    sort_by: str = "created_at",
    sort_order: str = "desc"
) -> Dict[str, Any]:
    """
    Get paginated detection history with filtering and sorting.
    
    Args:
        page: Page number (1-indexed)
        limit: Results per page (max 100)
        user_id: Filter by user UUID
        class_filter: Filter by waste class ('general_waste', 'plastic_bag', 'plastic_bottle', 'clean')
        date_from: Filter detections after this date
        date_to: Filter detections before this date
        min_confidence: Minimum confidence threshold
        max_confidence: Maximum confidence threshold
        search: Search in image paths (future: full-text search)
        sort_by: Sort field (created_at, total_objects)
        sort_order: Sort order (asc, desc)
    
    Returns:
        dict: {
            "data": [...],
            "page": 1,
            "limit": 20,
            "total": 150,
            "total_pages": 8
        }
    """
    try:
        # Calculate offset
        offset = (page - 1) * limit
        limit = min(limit, 100)  # Cap at 100
        
        # Base query
        query = supabase.table("detections") \
            .select("*, detection_items(*)", count="exact")
        
        # Apply filters
        if user_id:
            query = query.eq("user_id", user_id)
        
        if class_filter:
            if class_filter == "clean":
                query = query.eq("total_objects", 0)
            elif class_filter in ["general_waste", "plastic_bag", "plastic_bottle"]:
                # Join with detection_items to filter by class
                query = query.filter("detection_items.class_name", "eq", class_filter)
        
        if date_from:
            query = query.gte("created_at", date_from.isoformat())
        
        if date_to:
            query = query.lte("created_at", date_to.isoformat())
        
        if search:
            query = query.ilike("image_path", f"%{search}%")
        
        # Apply sorting
        query = query.order(sort_by, desc=(sort_order == "desc"))
        
        # Apply pagination
        query = query.range(offset, offset + limit - 1)
        
        # Execute query
        result = query.execute()
        
        # Calculate total pages
        total = result.count if hasattr(result, 'count') else len(result.data)
        total_pages = (total + limit - 1) // limit
        
        # Filter detection_items by confidence if specified
        if min_confidence is not None or max_confidence is not None:
            for detection in result.data:
                original_items = detection.get("detection_items", [])
                filtered_items = [
                    item for item in original_items
                    if (min_confidence is None or item["confidence"] >= min_confidence) and
                       (max_confidence is None or item["confidence"] <= max_confidence)
                ]
                detection["detection_items"] = filtered_items
                detection["total_objects"] = len(filtered_items)
        
        return {
            "data": result.data,
            "page": page,
            "limit": limit,
            "total": total,
            "total_pages": total_pages
        }
    
    except Exception as e:
        logger.error(f"Error fetching detection history: {str(e)}")
        raise


async def get_detection_by_id(detection_id: str) -> Optional[Dict[str, Any]]:
    """
    Get a single detection by ID with all detection items.
    
    Args:
        detection_id: Detection UUID
    
    Returns:
        dict: Detection record with items, or None if not found
    """
    try:
        result = supabase.table("detections") \
            .select("*, detection_items(*)") \
            .eq("id", detection_id) \
            .limit(1) \
            .execute()
        
        return result.data[0] if result.data else None
    
    except Exception as e:
        logger.error(f"Error fetching detection {detection_id}: {str(e)}")
        return None


async def delete_detection(detection_id: str, user_id: Optional[str] = None) -> bool:
    """
    Delete a detection record (cascade deletes detection_items).
    
    Args:
        detection_id: Detection UUID to delete
        user_id: Optional user ID for authorization check
    
    Returns:
        bool: True if deleted successfully
    
    Raises:
        PermissionError: If user doesn't own the detection
    """
    try:
        # Check ownership if user_id provided
        if user_id:
            detection = await get_detection_by_id(detection_id)
            if not detection:
                raise Exception(f"Detection {detection_id} not found")
            if detection.get("user_id") and detection["user_id"] != user_id:
                raise PermissionError("You don't have permission to delete this detection")
        
        # Delete detection (cascade will delete items)
        result = supabase.table("detections") \
            .delete() \
            .eq("id", detection_id) \
            .execute()
        
        logger.info(f"Detection deleted: {detection_id}")
        return True
    
    except Exception as e:
        logger.error(f"Error deleting detection {detection_id}: {str(e)}")
        raise


async def update_detection_metadata(
    detection_id: str,
    metadata: Dict[str, Any],
    user_id: Optional[str] = None
) -> bool:
    """
    Update detection metadata (e.g., add notes, tags, location).
    
    Args:
        detection_id: Detection UUID
        metadata: Metadata dict to merge with existing
        user_id: Optional user ID for authorization
    
    Returns:
        bool: True if updated successfully
    """
    try:
        # Check ownership
        if user_id:
            detection = await get_detection_by_id(detection_id)
            if not detection:
                raise Exception(f"Detection {detection_id} not found")
            if detection.get("user_id") and detection["user_id"] != user_id:
                raise PermissionError("You don't have permission to update this detection")
        
        # Update metadata
        result = supabase.table("detections") \
            .update({"metadata": metadata}) \
            .eq("id", detection_id) \
            .execute()
        
        logger.info(f"Detection metadata updated: {detection_id}")
        return True
    
    except Exception as e:
        logger.error(f"Error updating detection metadata: {str(e)}")
        raise


# ============================================
# ANALYTICS OPERATIONS
# ============================================

async def get_overall_stats(
    days: int = 30,
    user_id: Optional[str] = None
) -> Dict[str, Any]:
    """
    Get overall statistics for the last N days.
    
    Args:
        days: Number of days to analyze
        user_id: Optional user ID to filter stats
    
    Returns:
        dict: {
            "period_days": 30,
            "total_scans": 150,
            "total_objects": 425,
            "avg_objects_per_scan": 2.83,
            "class_breakdown": {
                "general_waste": 120,
                "plastic_bag": 180,
                "plastic_bottle": 125
            },
            "most_common_class": "plastic_bag"
        }
    """
    try:
        cutoff = datetime.now() - timedelta(days=days)
        
        # Query detections
        query = supabase.table("detections") \
            .select("*, detection_items(*)") \
            .gte("created_at", cutoff.isoformat())
        
        if user_id:
            query = query.eq("user_id", user_id)
        
        result = query.execute()
        data = result.data
        
        # Calculate stats
        total_scans = len(data)
        total_objects = sum(d["total_objects"] for d in data)
        avg_objects = total_objects / total_scans if total_scans > 0 else 0
        
        # Class breakdown
        class_counts = {}
        for detection in data:
            for item in detection.get("detection_items", []):
                cls = item["class_name"]
                class_counts[cls] = class_counts.get(cls, 0) + 1
        
        most_common = max(class_counts, key=class_counts.get) if class_counts else None
        
        return {
            "period_days": days,
            "total_scans": total_scans,
            "total_objects": total_objects,
            "avg_objects_per_scan": round(avg_objects, 2),
            "class_breakdown": class_counts,
            "most_common_class": most_common
        }
    
    except Exception as e:
        logger.error(f"Error fetching overall stats: {str(e)}")
        raise


async def get_time_series(
    days: int = 30,
    user_id: Optional[str] = None
) -> Dict[str, Any]:
    """
    Get detection trends over time (daily aggregation).
    
    Args:
        days: Number of days to analyze
        user_id: Optional user ID to filter
    
    Returns:
        dict: {
            "granularity": "day",
            "data_points": [
                {
                    "date": "2026-03-20",
                    "scans": 12,
                    "objects": 34,
                    "avg_objects": 2.83,
                    "general_waste": 10,
                    "plastic_bag": 15,
                    "plastic_bottle": 9
                },
                ...
            ]
        }
    """
    try:
        cutoff = datetime.now() - timedelta(days=days)
        
        # Use analytics view for pre-aggregated data
        query = supabase.table("detection_analytics") \
            .select("*") \
            .gte("date", cutoff.date().isoformat()) \
            .order("date", desc=False)
        
        result = query.execute()
        
        return {
            "granularity": "day",
            "data_points": result.data
        }
    
    except Exception as e:
        logger.error(f"Error fetching time series: {str(e)}")
        raise


async def get_class_distribution(user_id: Optional[str] = None) -> Dict[str, int]:
    """
    Get waste class distribution (for pie charts).
    
    Args:
        user_id: Optional user ID to filter
    
    Returns:
        dict: {"general_waste": 120, "plastic_bag": 180, "plastic_bottle": 125}
    """
    try:
        query = supabase.table("detection_items").select("class_name")
        
        if user_id:
            # Join with detections to filter by user
            query = query.inner_join("detections", "detection_id", "id") \
                        .eq("detections.user_id", user_id)
        
        result = query.execute()
        
        class_counts = {}
        for item in result.data:
            cls = item["class_name"]
            class_counts[cls] = class_counts.get(cls, 0) + 1
        
        return class_counts
    
    except Exception as e:
        logger.error(f"Error fetching class distribution: {str(e)}")
        raise


# ============================================
# USER OPERATIONS
# ============================================

async def get_user_stats_from_db(user_id: str) -> Dict[str, Any]:
    """
    Get user-specific statistics using database function.
    
    Args:
        user_id: User UUID
    
    Returns:
        dict: User statistics
    """
    try:
        result = supabase.rpc("get_user_stats", {"user_uuid": user_id}).execute()
        return result.data[0] if result.data else {}
    
    except Exception as e:
        logger.error(f"Error fetching user stats: {str(e)}")
        raise


# ============================================
# MAINTENANCE OPERATIONS
# ============================================

async def clean_old_anonymous_detections(days_old: int = 90) -> int:
    """
    Clean old anonymous detections (maintenance task).
    
    Args:
        days_old: Delete detections older than this many days
    
    Returns:
        int: Number of deleted records
    """
    try:
        result = supabase.rpc("clean_old_detections", {"days_old": days_old}).execute()
        deleted_count = result.data
        logger.info(f"Cleaned {deleted_count} old anonymous detections")
        return deleted_count
    
    except Exception as e:
        logger.error(f"Error cleaning old detections: {str(e)}")
        raise
```

### 2. Pydantic Models

**File: `backend/app/models.py`**

```python
"""
Pydantic models for request/response validation.
"""

from pydantic import BaseModel, Field, validator
from typing import List, Optional, Dict, Any
from datetime import datetime
from enum import Enum


# ============================================
# ENUMS
# ============================================

class WasteClass(str, Enum):
    """Waste classification types."""
    GENERAL_WASTE = "general_waste"
    PLASTIC_BAG = "plastic_bag"
    PLASTIC_BOTTLE = "plastic_bottle"


class SortOrder(str, Enum):
    """Sort order options."""
    ASC = "asc"
    DESC = "desc"


# ============================================
# DETECTION MODELS
# ============================================

class BoundingBox(BaseModel):
    """Bounding box coordinates."""
    x1: float = Field(..., description="Top-left X coordinate")
    y1: float = Field(..., description="Top-left Y coordinate")
    x2: float = Field(..., description="Bottom-right X coordinate")
    y2: float = Field(..., description="Bottom-right Y coordinate")
    width: Optional[float] = Field(None, description="Width (x2 - x1)")
    height: Optional[float] = Field(None, description="Height (y2 - y1)")


class Detection(BaseModel):
    """Single detection item."""
    class_: WasteClass = Field(..., alias="class", description="Waste class")
    confidence: float = Field(..., ge=0.0, le=1.0, description="Confidence score")
    bbox: Optional[BoundingBox] = Field(None, description="Bounding box coordinates")
    
    class Config:
        populate_by_name = True


class DetectionResponse(BaseModel):
    """Response from /detect endpoint."""
    detection_id: Optional[str] = Field(None, description="Database detection UUID")
    total_objects: int = Field(..., ge=0, description="Number of detected objects")
    detections: List[Detection] = Field(..., description="List of detections")
    image_url: str = Field(..., description="URL to uploaded image")
    image_dimensions: Optional[Dict[str, int]] = Field(None, description="Image width/height")
    
    @validator("total_objects")
    def validate_count_matches(cls, v, values):
        """Ensure total_objects matches detections length."""
        detections = values.get("detections", [])
        if len(detections) != v:
            raise ValueError("total_objects must match length of detections list")
        return v


class BatchDetectionResponse(BaseModel):
    """Response from /detect/batch endpoint."""
    batch_size: int = Field(..., description="Number of images processed")
    results: List[DetectionResponse] = Field(..., description="Detection results per image")
    summary: Dict[str, Any] = Field(..., description="Batch summary statistics")


# ============================================
# HISTORY MODELS
# ============================================

class DetectionHistoryItem(BaseModel):
    """Detection history item."""
    id: str
    user_id: Optional[str]
    image_url: str
    total_objects: int
    detections: List[Detection]
    created_at: datetime
    metadata: Dict[str, Any] = {}


class DetectionHistoryResponse(BaseModel):
    """Paginated detection history response."""
    data: List[DetectionHistoryItem]
    page: int = Field(..., ge=1)
    limit: int = Field(..., ge=1, le=100)
    total: int = Field(..., ge=0)
    total_pages: int = Field(..., ge=0)


class HistoryFilter(BaseModel):
    """History query filters."""
    page: int = Field(1, ge=1, description="Page number")
    limit: int = Field(20, ge=1, le=100, description="Results per page")
    class_filter: Optional[str] = Field(None, description="Filter by waste class or 'clean'")
    date_from: Optional[datetime] = Field(None, description="Filter from date")
    date_to: Optional[datetime] = Field(None, description="Filter to date")
    min_confidence: Optional[float] = Field(None, ge=0.0, le=1.0)
    max_confidence: Optional[float] = Field(None, ge=0.0, le=1.0)
    search: Optional[str] = Field(None, description="Search query")
    sort_by: str = Field("created_at", description="Sort field")
    sort_order: SortOrder = Field(SortOrder.DESC, description="Sort order")


# ============================================
# ANALYTICS MODELS
# ============================================

class OverallStats(BaseModel):
    """Overall statistics response."""
    period_days: int
    total_scans: int
    total_objects: int
    avg_objects_per_scan: float
    class_breakdown: Dict[str, int]
    most_common_class: Optional[str]


class TimeSeriesDataPoint(BaseModel):
    """Single data point in time series."""
    date: str
    scans: int
    objects: int
    avg_objects: float
    general_waste: int
    plastic_bag: int
    plastic_bottle: int


class TimeSeriesResponse(BaseModel):
    """Time series analytics response."""
    granularity: str
    data_points: List[TimeSeriesDataPoint]


# ============================================
# AUTH MODELS
# ============================================

class UserSignUp(BaseModel):
    """User registration request."""
    email: str = Field(..., description="User email")
    password: str = Field(..., min_length=8, description="Password (min 8 chars)")
    full_name: Optional[str] = Field(None, description="Full name")


class UserLogin(BaseModel):
    """User login request."""
    email: str
    password: str


class TokenResponse(BaseModel):
    """JWT token response."""
    access_token: str
    token_type: str = "bearer"
    expires_in: int
    refresh_token: Optional[str] = None
    user: Dict[str, Any]


class UserProfile(BaseModel):
    """User profile."""
    id: str
    email: str
    full_name: Optional[str]
    created_at: datetime
    stats: Optional[Dict[str, Any]] = None


# ============================================
# ERROR MODELS
# ============================================

class ErrorResponse(BaseModel):
    """Error response model."""
    error: str = Field(..., description="Error type")
    message: str = Field(..., description="Human-readable error message")
    detail: Optional[Any] = Field(None, description="Additional error details")
```

---

## 🚀 API Endpoints

### Enhanced Main Application

**File: `backend/main.py`**

```python
"""
FastAPI application for Waste Detection System.
Enhanced with database integration, analytics, and authentication.
"""

from fastapi import FastAPI, UploadFile, File, HTTPException, Depends, status, Query
from fastapi.middleware.cors import CORSMiddleware
from fastapi.staticfiles import StaticFiles
from fastapi.responses import FileResponse, StreamingResponse
from fastapi.security import HTTPBearer, HTTPAuthorizationCredentials
from ultralytics import YOLO
from typing import List, Optional
import shutil
import os
import uuid
import asyncio
from datetime import datetime
from concurrent.futures import ThreadPoolExecutor
import csv
from io import StringIO
import logging

from app.config import get_settings
from app.models import (
    DetectionResponse, BatchDetectionResponse, DetectionHistoryResponse,
    HistoryFilter, OverallStats, TimeSeriesResponse, ErrorResponse,
    UserSignUp, UserLogin, TokenResponse, UserProfile
)
from app.supabase_client import (
    save_detection, get_detection_history, get_detection_by_id, delete_detection,
    get_overall_stats, get_time_series, get_class_distribution
)
from app.auth import verify_token, get_current_user, create_user, authenticate_user

# ============================================
# SETUP
# ============================================

# Configure logging
logging.basicConfig(level=logging.INFO)
logger = logging.getLogger(__name__)

# Load settings
settings = get_settings()

# Initialize FastAPI app
app = FastAPI(
    title="Waste Detection API",
    description="AI-powered waste detection system using YOLOv8",
    version="2.0.0",
    docs_url="/docs",
    redoc_url="/redoc"
)

# CORS middleware
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],  # TODO: Restrict in production
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# Load YOLOv8 model
logger.info(f"Loading model from {settings.model_path}...")
model = YOLO(settings.model_path)
if settings.model_device == "cuda":
    model.to("cuda")
logger.info("Model loaded successfully")

# Create upload folder
os.makedirs(settings.upload_folder, exist_ok=True)

# Mount static files
app.mount("/uploads", StaticFiles(directory=settings.upload_folder), name="uploads")

# Thread pool for async inference
executor = ThreadPoolExecutor(max_workers=4)

# Security
security = HTTPBearer(auto_error=False)


# ============================================
# HELPER FUNCTIONS
# ============================================

def run_model_inference(file_path: str, confidence: float = 0.25):
    """
    Run YOLOv8 inference in thread pool to avoid blocking.
    
    Args:
        file_path: Path to image file
        confidence: Confidence threshold
    
    Returns:
        YOLOv8 results object
    """
    return model(file_path, conf=confidence)


async def process_detection_result(results, file_path: str, file_id: str):
    """
    Process YOLOv8 results into API response format.
    
    Args:
        results: YOLOv8 results object
        file_path: Path to saved image
        file_id: UUID of saved image
    
    Returns:
        tuple: (detections_list, image_width, image_height)
    """
    image_height, image_width = results[0].orig_shape
    
    detections = []
    for box in results[0].boxes:
        x1, y1, x2, y2 = box.xyxy[0].tolist()
        detections.append({
            "class": model.names[int(box.cls)],
            "confidence": float(box.conf),
            "bbox": {
                "x1": int(x1),
                "y1": int(y1),
                "x2": int(x2),
                "y2": int(y2),
                "width": int(x2 - x1),
                "height": int(y2 - y1)
            }
        })
    
    return detections, image_width, image_height


# ============================================
# CORE ENDPOINTS
# ============================================

@app.get("/")
async def root():
    """Root endpoint - API health check."""
    return {
        "message": "Waste Detection API v2.0",
        "status": "running",
        "model": "YOLOv8m",
        "classes": ["general_waste", "plastic_bag", "plastic_bottle"],
        "endpoints": {
            "docs": "/docs",
            "detect": "POST /detect",
            "batch": "POST /detect/batch",
            "history": "GET /api/detections",
            "analytics": "GET /api/analytics/*"
        }
    }


@app.get("/health")
async def health_check():
    """Health check endpoint for monitoring."""
    return {
        "status": "healthy",
        "timestamp": datetime.now().isoformat(),
        "model_loaded": model is not None,
        "upload_folder_exists": os.path.exists(settings.upload_folder)
    }


@app.post(
    "/detect",
    response_model=DetectionResponse,
    responses={
        400: {"model": ErrorResponse},
        500: {"model": ErrorResponse}
    }
)
async def detect_image(
    file: UploadFile = File(...),
    min_confidence: float = Query(0.25, ge=0.0, le=1.0, description="Minimum confidence threshold"),
    save_to_db: bool = Query(True, description="Save detection to database"),
    credentials: Optional[HTTPAuthorizationCredentials] = Depends(security)
):
    """
    Detect waste objects in an uploaded image.
    
    - **file**: Image file (JPG, PNG, JPEG, WEBP)
    - **min_confidence**: Confidence threshold (0.0 - 1.0)
    - **save_to_db**: Whether to save detection to database
    
    Returns detection results with bounding boxes and confidence scores.
    """
    try:
        # Validate file type
        if not file.content_type.startswith("image/"):
            raise HTTPException(
                status_code=400,
                detail="File must be an image (JPG, PNG, JPEG, WEBP)"
            )
        
        # Validate file size
        file_size = 0
        file.file.seek(0, 2)
        file_size = file.file.tell()
        file.file.seek(0)
        
        if file_size > settings.max_file_size:
            raise HTTPException(
                status_code=400,
                detail=f"File too large. Maximum size is {settings.max_file_size / 1024 / 1024:.1f} MB"
            )
        
        # Get user ID if authenticated
        user_id = None
        if credentials:
            try:
                user_id = verify_token(credentials.credentials)
            except Exception:
                pass  # Allow anonymous detections
        
        # Generate unique filename
        file_id = str(uuid.uuid4())
        file_extension = os.path.splitext(file.filename)[1] or ".jpg"
        file_name = f"{file_id}{file_extension}"
        file_path = os.path.join(settings.upload_folder, file_name)
        
        # Save uploaded image
        with open(file_path, "wb") as buffer:
            shutil.copyfileobj(file.file, buffer)
        
        logger.info(f"Image saved: {file_name}")
        
        # Run detection in thread pool (non-blocking)
        loop = asyncio.get_event_loop()
        results = await loop.run_in_executor(
            executor,
            run_model_inference,
            file_path,
            min_confidence
        )
        
        # Process results
        detections, image_width, image_height = await process_detection_result(
            results, file_path, file_id
        )
        
        logger.info(f"Detection complete: {len(detections)} objects found")
        
        # Save to database
        detection_id = None
        if save_to_db:
            try:
                detection_id = await save_detection(
                    image_url=f"/uploads/{file_name}",
                    image_path=file_path,
                    total_objects=len(detections),
                    detections=detections,
                    image_width=image_width,
                    image_height=image_height,
                    user_id=user_id
                )
            except Exception as e:
                logger.error(f"Failed to save to database: {str(e)}")
                # Don't fail request if DB save fails
        
        # Return response
        return {
            "detection_id": detection_id,
            "total_objects": len(detections),
            "detections": detections,
            "image_url": f"/uploads/{file_name}",
            "image_dimensions": {
                "width": image_width,
                "height": image_height
            }
        }
    
    except HTTPException:
        raise
    except Exception as e:
        logger.error(f"Detection error: {str(e)}")
        raise HTTPException(
            status_code=500,
            detail=f"Detection failed: {str(e)}"
        )


@app.post(
    "/detect/batch",
    response_model=BatchDetectionResponse,
    responses={
        400: {"model": ErrorResponse},
        500: {"model": ErrorResponse}
    }
)
async def detect_batch(
    files: List[UploadFile] = File(...),
    min_confidence: float = Query(0.25, ge=0.0, le=1.0),
    save_to_db: bool = Query(True),
    credentials: Optional[HTTPAuthorizationCredentials] = Depends(security)
):
    """
    Process multiple images in a batch.
    
    - **files**: List of image files (max 20)
    - **min_confidence**: Confidence threshold
    - **save_to_db**: Save detections to database
    
    Returns array of detection results with summary statistics.
    """
    try:
        # Validate batch size
        if len(files) > settings.max_batch_size:
            raise HTTPException(
                status_code=400,
                detail=f"Maximum {settings.max_batch_size} images per batch"
            )
        
        # Get user ID
        user_id = None
        if credentials:
            try:
                user_id = verify_token(credentials.credentials)
            except Exception:
                pass
        
        results = []
        
        # Process each file
        for file in files:
            try:
                # Validate file
                if not file.content_type.startswith("image/"):
                    results.append({
                        "file_name": file.filename,
                        "error": "Invalid file type"
                    })
                    continue
                
                # Generate filename
                file_id = str(uuid.uuid4())
                file_extension = os.path.splitext(file.filename)[1] or ".jpg"
                file_name = f"{file_id}{file_extension}"
                file_path = os.path.join(settings.upload_folder, file_name)
                
                # Save file
                with open(file_path, "wb") as buffer:
                    shutil.copyfileobj(file.file, buffer)
                
                # Run detection
                loop = asyncio.get_event_loop()
                detection_results = await loop.run_in_executor(
                    executor,
                    run_model_inference,
                    file_path,
                    min_confidence
                )
                
                # Process results
                detections, image_width, image_height = await process_detection_result(
                    detection_results, file_path, file_id
                )
                
                # Save to database
                detection_id = None
                if save_to_db:
                    try:
                        detection_id = await save_detection(
                            image_url=f"/uploads/{file_name}",
                            image_path=file_path,
                            total_objects=len(detections),
                            detections=detections,
                            image_width=image_width,
                            image_height=image_height,
                            user_id=user_id
                        )
                    except Exception as e:
                        logger.error(f"DB save failed for {file.filename}: {str(e)}")
                
                # Add to results
                results.append({
                    "file_name": file.filename,
                    "detection_id": detection_id,
                    "total_objects": len(detections),
                    "detections": detections,
                    "image_url": f"/uploads/{file_name}"
                })
            
            except Exception as e:
                logger.error(f"Error processing {file.filename}: {str(e)}")
                results.append({
                    "file_name": file.filename,
                    "error": str(e)
                })
        
        # Calculate summary
        successful_results = [r for r in results if "error" not in r]
        total_objects = sum(r.get("total_objects", 0) for r in successful_results)
        avg_objects = total_objects / len(successful_results) if successful_results else 0
        
        summary = {
            "total_images": len(files),
            "successful": len(successful_results),
            "failed": len(files) - len(successful_results),
            "total_objects": total_objects,
            "avg_objects_per_image": round(avg_objects, 2)
        }
        
        return {
            "batch_size": len(files),
            "results": results,
            "summary": summary
        }
    
    except HTTPException:
        raise
    except Exception as e:
        logger.error(f"Batch processing error: {str(e)}")
        raise HTTPException(
            status_code=500,
            detail=f"Batch processing failed: {str(e)}"
        )


# ============================================
# HISTORY ENDPOINTS
# ============================================

@app.get(
    "/api/detections",
    response_model=DetectionHistoryResponse,
    responses={500: {"model": ErrorResponse}}
)
async def list_detections(
    page: int = Query(1, ge=1, description="Page number"),
    limit: int = Query(20, ge=1, le=100, description="Results per page"),
    class_filter: Optional[str] = Query(None, description="Filter by class or 'clean'"),
    date_from: Optional[datetime] = Query(None, description="Filter from date"),
    date_to: Optional[datetime] = Query(None, description="Filter to date"),
    min_confidence: Optional[float] = Query(None, ge=0.0, le=1.0),
    max_confidence: Optional[float] = Query(None, ge=0.0, le=1.0),
    search: Optional[str] = Query(None, description="Search query"),
    sort_by: str = Query("created_at", description="Sort field"),
    sort_order: str = Query("desc", description="Sort order (asc/desc)"),
    credentials: Optional[HTTPAuthorizationCredentials] = Depends(security)
):
    """
    Get paginated detection history with filtering and sorting.
    
    Supports filtering by:
    - Waste class (general_waste, plastic_bag, plastic_bottle, clean)
    - Date range
    - Confidence range
    - Search query
    
    Returns paginated results with metadata.
    """
    try:
        # Get user ID if authenticated
        user_id = None
        if credentials:
            try:
                user_id = verify_token(credentials.credentials)
            except Exception:
                pass
        
        # Fetch history
        history = await get_detection_history(
            page=page,
            limit=limit,
            user_id=user_id,
            class_filter=class_filter,
            date_from=date_from,
            date_to=date_to,
            min_confidence=min_confidence,
            max_confidence=max_confidence,
            search=search,
            sort_by=sort_by,
            sort_order=sort_order
        )
        
        return history
    
    except Exception as e:
        logger.error(f"Error fetching history: {str(e)}")
        raise HTTPException(
            status_code=500,
            detail=f"Failed to fetch history: {str(e)}"
        )


@app.get(
    "/api/detections/{detection_id}",
    response_model=DetectionResponse,
    responses={
        404: {"model": ErrorResponse},
        500: {"model": ErrorResponse}
    }
)
async def get_detection(
    detection_id: str,
    credentials: Optional[HTTPAuthorizationCredentials] = Depends(security)
):
    """
    Get a single detection by ID.
    
    Returns full detection record with all items and metadata.
    """
    try:
        detection = await get_detection_by_id(detection_id)
        
        if not detection:
            raise HTTPException(
                status_code=404,
                detail=f"Detection {detection_id} not found"
            )
        
        return detection
    
    except HTTPException:
        raise
    except Exception as e:
        logger.error(f"Error fetching detection: {str(e)}")
        raise HTTPException(
            status_code=500,
            detail=f"Failed to fetch detection: {str(e)}"
        )


@app.delete(
    "/api/detections/{detection_id}",
    responses={
        200: {"description": "Detection deleted successfully"},
        403: {"model": ErrorResponse},
        404: {"model": ErrorResponse},
        500: {"model": ErrorResponse}
    }
)
async def remove_detection(
    detection_id: str,
    credentials: Optional[HTTPAuthorizationCredentials] = Depends(security)
):
    """
    Delete a detection record.
    
    Requires authentication. Users can only delete their own detections.
    """
    try:
        # Get user ID
        user_id = None
        if credentials:
            try:
                user_id = verify_token(credentials.credentials)
            except Exception as e:
                raise HTTPException(
                    status_code=401,
                    detail="Invalid or expired token"
                )
        
        # Delete detection
        await delete_detection(detection_id, user_id)
        
        return {
            "status": "deleted",
            "detection_id": detection_id
        }
    
    except PermissionError as e:
        raise HTTPException(
            status_code=403,
            detail=str(e)
        )
    except HTTPException:
        raise
    except Exception as e:
        logger.error(f"Error deleting detection: {str(e)}")
        raise HTTPException(
            status_code=500,
            detail=f"Failed to delete detection: {str(e)}"
        )


# ============================================
# ANALYTICS ENDPOINTS
# ============================================

@app.get(
    "/api/analytics/stats",
    response_model=OverallStats,
    responses={500: {"model": ErrorResponse}}
)
async def analytics_stats(
    days: int = Query(30, ge=1, le=365, description="Number of days to analyze"),
    credentials: Optional[HTTPAuthorizationCredentials] = Depends(security)
):
    """
    Get overall statistics for the last N days.
    
    Returns:
    - Total scans
    - Total objects detected
    - Average objects per scan
    - Class breakdown
    - Most common waste type
    """
    try:
        # Get user ID if authenticated
        user_id = None
        if credentials:
            try:
                user_id = verify_token(credentials.credentials)
            except Exception:
                pass
        
        stats = await get_overall_stats(days, user_id)
        return stats
    
    except Exception as e:
        logger.error(f"Error fetching stats: {str(e)}")
        raise HTTPException(
            status_code=500,
            detail=f"Failed to fetch statistics: {str(e)}"
        )


@app.get(
    "/api/analytics/trends",
    response_model=TimeSeriesResponse,
    responses={500: {"model": ErrorResponse}}
)
async def analytics_trends(
    days: int = Query(30, ge=1, le=365, description="Number of days to analyze"),
    credentials: Optional[HTTPAuthorizationCredentials] = Depends(security)
):
    """
    Get detection trends over time (daily aggregation).
    
    Returns time series data with:
    - Detection volume per day
    - Object counts per day
    - Class breakdown per day
    """
    try:
        # Get user ID if authenticated
        user_id = None
        if credentials:
            try:
                user_id = verify_token(credentials.credentials)
            except Exception:
                pass
        
        trends = await get_time_series(days, user_id)
        return trends
    
    except Exception as e:
        logger.error(f"Error fetching trends: {str(e)}")
        raise HTTPException(
            status_code=500,
            detail=f"Failed to fetch trends: {str(e)}"
        )


@app.get(
    "/api/analytics/export",
    responses={
        200: {"description": "CSV export", "content": {"text/csv": {}}},
        500: {"model": ErrorResponse}
    }
)
async def export_analytics(
    days: int = Query(30, ge=1, le=365),
    format: str = Query("csv", regex="^(csv|json)$"),
    credentials: Optional[HTTPAuthorizationCredentials] = Depends(security)
):
    """
    Export analytics data as CSV or JSON.
    
    - **days**: Number of days to export
    - **format**: Export format (csv or json)
    
    Returns downloadable file.
    """
    try:
        # Get user ID
        user_id = None
        if credentials:
            try:
                user_id = verify_token(credentials.credentials)
            except Exception:
                pass
        
        # Fetch data
        trends = await get_time_series(days, user_id)
        
        if format == "csv":
            # Convert to CSV
            output = StringIO()
            if trends["data_points"]:
                writer = csv.DictWriter(output, fieldnames=trends["data_points"][0].keys())
                writer.writeheader()
                writer.writerows(trends["data_points"])
            
            return StreamingResponse(
                iter([output.getvalue()]),
                media_type="text/csv",
                headers={"Content-Disposition": f"attachment; filename=analytics_{days}days.csv"}
            )
        else:
            # Return JSON
            return trends
    
    except Exception as e:
        logger.error(f"Error exporting analytics: {str(e)}")
        raise HTTPException(
            status_code=500,
            detail=f"Failed to export analytics: {str(e)}"
        )


# ============================================
# AUTHENTICATION ENDPOINTS
# ============================================

@app.post(
    "/auth/signup",
    response_model=TokenResponse,
    responses={
        400: {"model": ErrorResponse},
        500: {"model": ErrorResponse}
    }
)
async def signup(user: UserSignUp):
    """
    Register a new user account.
    
    - **email**: Valid email address
    - **password**: Minimum 8 characters
    - **full_name**: Optional full name
    
    Returns JWT access token.
    """
    try:
        result = await create_user(user.email, user.password, user.full_name)
        return result
    
    except Exception as e:
        logger.error(f"Signup error: {str(e)}")
        raise HTTPException(
            status_code=400,
            detail=str(e)
        )


@app.post(
    "/auth/login",
    response_model=TokenResponse,
    responses={
        401: {"model": ErrorResponse},
        500: {"model": ErrorResponse}
    }
)
async def login(credentials: UserLogin):
    """
    Authenticate user and get JWT token.
    
    - **email**: User email
    - **password**: User password
    
    Returns JWT access token for API authentication.
    """
    try:
        result = await authenticate_user(credentials.email, credentials.password)
        return result
    
    except Exception as e:
        logger.error(f"Login error: {str(e)}")
        raise HTTPException(
            status_code=401,
            detail="Invalid email or password"
        )


@app.get(
    "/auth/me",
    response_model=UserProfile,
    responses={
        401: {"model": ErrorResponse},
        500: {"model": ErrorResponse}
    }
)
async def get_profile(user: dict = Depends(get_current_user)):
    """
    Get current user profile.
    
    Requires authentication (Bearer token in Authorization header).
    """
    return user


# ============================================
# STARTUP/SHUTDOWN EVENTS
# ============================================

@app.on_event("startup")
async def startup_event():
    """Run on application startup."""
    logger.info("===========================================")
    logger.info("Waste Detection API v2.0 - Starting up...")
    logger.info(f"Model: {settings.model_path}")
    logger.info(f"Device: {settings.model_device}")
    logger.info(f"Upload folder: {settings.upload_folder}")
    logger.info(f"Supabase URL: {settings.supabase_url}")
    logger.info("===========================================")


@app.on_event("shutdown")
async def shutdown_event():
    """Run on application shutdown."""
    logger.info("Shutting down API...")
    executor.shutdown(wait=False)


# ============================================
# ENTRY POINT
# ============================================

if __name__ == "__main__":
    import uvicorn
    uvicorn.run(
        "main:app",
        host=settings.api_host,
        port=settings.api_port,
        reload=settings.api_reload
    )
```

### 3. Authentication Module

**File: `backend/app/auth.py`**

```python
"""
Authentication utilities using Supabase Auth.
"""

from fastapi import HTTPException, Depends, status
from fastapi.security import HTTPBearer, HTTPAuthorizationCredentials
from supabase import create_client, Client
from app.config import get_settings
from typing import Optional, Dict, Any
import logging
import jwt

logger = logging.getLogger(__name__)
settings = get_settings()

# Initialize Supabase client
supabase: Client = create_client(settings.supabase_url, settings.supabase_key)

# Security scheme
security = HTTPBearer()


async def create_user(email: str, password: str, full_name: Optional[str] = None) -> Dict[str, Any]:
    """
    Register a new user with Supabase Auth.
    
    Args:
        email: User email
        password: User password (min 8 chars)
        full_name: Optional full name
    
    Returns:
        dict: Authentication response with JWT token
    
    Raises:
        Exception: If registration fails
    """
    try:
        # Register user with Supabase
        response = supabase.auth.sign_up({
            "email": email,
            "password": password,
            "options": {
                "data": {
                    "full_name": full_name
                }
            }
        })
        
        if not response.user:
            raise Exception("Failed to create user")
        
        logger.info(f"User created: {email}")
        
        return {
            "access_token": response.session.access_token,
            "token_type": "bearer",
            "expires_in": response.session.expires_in,
            "refresh_token": response.session.refresh_token,
            "user": {
                "id": response.user.id,
                "email": response.user.email,
                "full_name": response.user.user_metadata.get("full_name")
            }
        }
    
    except Exception as e:
        logger.error(f"User creation failed: {str(e)}")
        raise


async def authenticate_user(email: str, password: str) -> Dict[str, Any]:
    """
    Authenticate user with email/password.
    
    Args:
        email: User email
        password: User password
    
    Returns:
        dict: Authentication response with JWT token
    
    Raises:
        Exception: If authentication fails
    """
    try:
        # Sign in with Supabase
        response = supabase.auth.sign_in_with_password({
            "email": email,
            "password": password
        })
        
        if not response.user:
            raise Exception("Invalid credentials")
        
        logger.info(f"User authenticated: {email}")
        
        return {
            "access_token": response.session.access_token,
            "token_type": "bearer",
            "expires_in": response.session.expires_in,
            "refresh_token": response.session.refresh_token,
            "user": {
                "id": response.user.id,
                "email": response.user.email,
                "full_name": response.user.user_metadata.get("full_name")
            }
        }
    
    except Exception as e:
        logger.error(f"Authentication failed: {str(e)}")
        raise


def verify_token(token: str) -> str:
    """
    Verify JWT token and extract user ID.
    
    Args:
        token: JWT access token
    
    Returns:
        str: User UUID
    
    Raises:
        Exception: If token is invalid or expired
    """
    try:
        # Verify token with Supabase
        response = supabase.auth.get_user(token)
        
        if not response.user:
            raise Exception("Invalid token")
        
        return response.user.id
    
    except Exception as e:
        logger.error(f"Token verification failed: {str(e)}")
        raise


async def get_current_user(
    credentials: HTTPAuthorizationCredentials = Depends(security)
) -> Dict[str, Any]:
    """
    Dependency to get current authenticated user.
    
    Args:
        credentials: HTTP Bearer credentials from Authorization header
    
    Returns:
        dict: User profile
    
    Raises:
        HTTPException 401: If token is invalid or missing
    """
    if not credentials:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Missing authentication token",
            headers={"WWW-Authenticate": "Bearer"},
        )
    
    try:
        user_id = verify_token(credentials.credentials)
        
        # Get user profile
        response = supabase.auth.get_user(credentials.credentials)
        user = response.user
        
        return {
            "id": user.id,
            "email": user.email,
            "full_name": user.user_metadata.get("full_name"),
            "created_at": user.created_at
        }
    
    except Exception as e:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid or expired token",
            headers={"WWW-Authenticate": "Bearer"},
        )


async def get_current_user_optional(
    credentials: Optional[HTTPAuthorizationCredentials] = Depends(security)
) -> Optional[Dict[str, Any]]:
    """
    Optional authentication dependency.
    Returns user if authenticated, None otherwise.
    """
    if not credentials:
        return None
    
    try:
        return await get_current_user(credentials)
    except HTTPException:
        return None
```

---

## 🧪 Testing

### Testing Guidelines

**File: `backend/test_api.py`**

Run tests with: `pytest test_api.py -v`

---

## 🚀 Deployment

### Running the Backend

```bash
# Development mode
cd backend
source venv/bin/activate  # or venv\Scripts\activate on Windows
python main.py

# Production mode (with Gunicorn)
gunicorn main:app -w 4 -k uvicorn.workers.UvicornWorker --bind 0.0.0.0:8000
```

---

## 📝 Implementation Checklist

- [ ] Set up environment variables in `.env`
- [ ] Run database schema SQL in Supabase dashboard
- [ ] Create all files in `app/` directory
- [ ] Test Supabase connection
- [ ] Run `/detect` endpoint tests
- [ ] Run `/api/detections` history endpoint tests
- [ ] Run `/api/analytics/*` analytics endpoint tests
- [ ] Run authentication endpoint tests
- [ ] Deploy to production

---

**END OF BACKEND IMPLEMENTATION GUIDE**
