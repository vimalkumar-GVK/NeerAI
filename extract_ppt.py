from pptx import Presentation
import sys

def extract_text(filename, out_file):
    out_file.write(f"\n=== {filename} ===\n")
    try:
        prs = Presentation(filename)
        for i, slide in enumerate(prs.slides):
            out_file.write(f"--- Slide {i+1} ---\n")
            for shape in slide.shapes:
                if hasattr(shape, "text"):
                    out_file.write(shape.text + "\n")
    except Exception as e:
        out_file.write(f"Error reading {filename}: {e}\n")

with open('d:\\AIWO\\ppt_contents_utf8.txt', 'w', encoding='utf-8') as f:
    extract_text('d:\\AIWO\\CheckPoint2.pptx', f)
    extract_text('d:\\AIWO\\CheckPoint3.pptx', f)
