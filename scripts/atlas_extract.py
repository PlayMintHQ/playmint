#!/usr/bin/env python3
"""Extract one native 16x16 RGBA sprite from Pixel Art Atlas ZIP.

Requires numpy and Pillow. Extraction is not a license or visual approval.
For batch use extract tokens.npy once and use a memory map.
"""
import argparse
import io
import zipfile
from pathlib import Path
import numpy as np
from PIL import Image


def extract_sprite(archive, row_id, output):
    with zipfile.ZipFile(archive) as z:
        palette = np.load(io.BytesIO(z.read("palette.npy")), allow_pickle=False)
        with z.open("tokens.npy") as tokens:
            version = np.lib.format.read_magic(tokens)
            if version == (1, 0):
                shape, fortran, dtype = np.lib.format.read_array_header_1_0(tokens)
            elif version == (2, 0):
                shape, fortran, dtype = np.lib.format.read_array_header_2_0(tokens)
            else:
                raise ValueError(f"Unsupported NPY version: {version}")
            if len(shape) != 2 or shape[1] != 256 or fortran or dtype.kind != "u":
                raise ValueError("Unexpected atlas layout")
            if not isinstance(row_id, int) or not 0 <= row_id < shape[0]:
                raise IndexError("Atlas row outside valid range")
            tokens.seek(tokens.tell() + row_id * 256 * dtype.itemsize)
            raw = tokens.read(256 * dtype.itemsize)
            if len(raw) != 256 * dtype.itemsize:
                raise ValueError("Incomplete atlas row")
            pixels = np.frombuffer(raw, dtype=dtype).reshape(16, 16)
        if palette.ndim != 2 or palette.shape[1] != 3 or pixels.max() >= len(palette):
            raise ValueError("Invalid RGB palette or index")
        rgba = np.dstack((palette[pixels], (pixels != 0).astype("uint8") * 255)).astype("uint8")
        rgba[pixels == 0] = 0
        output = Path(output)
        if output.suffix.lower() != ".png":
            raise ValueError("Output must be PNG")
        output.parent.mkdir(parents=True, exist_ok=True)
        Image.fromarray(rgba).save(output)
        return output


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("archive")
    parser.add_argument("row_id", type=int)
    parser.add_argument("output")
    args = parser.parse_args()
    extract_sprite(args.archive, args.row_id, args.output)
