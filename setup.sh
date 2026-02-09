#!/bin/bash

# Setup script for macOS/Linux
# This script automates the setup process for the waste detection system

echo ""
echo "================================"
echo "Waste Detection System - Setup"
echo "================================"
echo ""

# Check if Python is installed
if ! command -v python3 &> /dev/null; then
    echo "ERROR: Python 3 is not installed"
    echo "Please install Python 3.8+ using:"
    echo "  macOS: brew install python3"
    echo "  Ubuntu: sudo apt-get install python3 python3-venv"
    exit 1
fi

python3 --version

echo "[1/5] Python found. Creating virtual environment..."
cd backend
python3 -m venv venv
if [ $? -ne 0 ]; then
    echo "ERROR: Failed to create virtual environment"
    exit 1
fi

echo "[2/5] Activating virtual environment..."
source venv/bin/activate
if [ $? -ne 0 ]; then
    echo "ERROR: Failed to activate virtual environment"
    exit 1
fi

echo "[3/5] Installing dependencies..."
pip install --upgrade pip
pip install -r requirements.txt
if [ $? -ne 0 ]; then
    echo "ERROR: Failed to install dependencies"
    exit 1
fi

echo "[4/5] Checking for .env file..."
if [ ! -f ".env" ]; then
    echo "Creating .env from template..."
    cp .env.example .env
    echo ""
    echo "IMPORTANT: Please edit .env and add your Supabase credentials!"
    echo ""
fi

echo "[5/5] Setup complete!"
echo ""
echo "================================"
echo "Next steps:"
echo "================================"
echo ""
echo "1. Edit backend/.env with your Supabase credentials"
echo "2. Ensure model weights exist at: ../runs/detect/waste_v2/weights/best.pt"
echo "3. Activate venv: source backend/venv/bin/activate"
echo "4. Run: python main.py"
echo ""
echo "API will be available at: http://localhost:8000"
echo ""
