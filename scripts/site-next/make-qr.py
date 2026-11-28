"""Generate a replacement QR PNG from an explicit payload (pip install qrcode pillow)."""
import argparse
from pathlib import Path

import qrcode
from PIL import Image

parser = argparse.ArgumentParser()
parser.add_argument("payload")
parser.add_argument("destination", type=Path)
args = parser.parse_args()
code = qrcode.QRCode(error_correction=qrcode.constants.ERROR_CORRECT_H, border=4, box_size=24)
code.add_data(args.payload)
code.make(fit=True)
png = code.make_image(fill_color="#12203A", back_color="#F4F3EF").convert("RGB")
png.save(args.destination, optimize=True)
