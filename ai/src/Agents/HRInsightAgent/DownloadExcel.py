import requests

import requests
import os
from tools import read_hr_excel

file_path = r"C:\Users\MSI\Downloads\app-main\app-main\ai\src\Agents\HRInsightAgent\data\hr_test_october_2025.xlsx"

def download_excel(file_path: str, url: str = None) -> str:

    # If URL is provided → download
    if url:
        print(f"Downloading from {url} → {file_path}")
        try:
            response = requests.get(url)
            response.raise_for_status()
            with open(file_path, "wb") as f:
                f.write(response.content)
        except Exception as e:
            raise RuntimeError(f"Download failed: {e}")
    else:
        print(f"No URL provided. Using local file: {file_path}")

    # Final check: file must exist
    if not os.path.isfile(file_path):
        raise FileNotFoundError(f"File not found: {file_path}")

    return file_path

download_excel(file_path=file_path, url=None)

