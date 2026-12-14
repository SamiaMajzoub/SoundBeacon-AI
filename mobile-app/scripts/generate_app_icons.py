"""Builds the app icon, adaptive icon layers, splash and favicon from assets/brand/logo.png.
Needs pillow, numpy, scipy. Run from the project root."""
from pathlib import Path

import numpy as np
from PIL import Image
from scipy import ndimage

ROOT = Path(__file__).resolve().parent.parent
BRAND = ROOT / 'assets' / 'brand'
OUT = ROOT / 'assets' / 'images'

# Brand gradient, taken from the logo (left blue -> right navy).
TOP_LEFT = np.array([0x16, 0x49, 0xD2], float)
BOTTOM_RIGHT = np.array([0x0F, 0x21, 0x60], float)
SS = 4  # supersampling for smooth edges


def ear_mask_from_logo() -> tuple[np.ndarray, np.ndarray]:
    """Returns (silhouette, holes) of the ear as float alpha arrays at logo resolution."""
    alpha = np.asarray(Image.open(BRAND / 'logo.png'))[..., 3].astype(float) / 255
    labels, count = ndimage.label(alpha > 0.5)
    boxes = ndimage.find_objects(labels)
    ear_id = max(range(1, count + 1), key=lambda i: boxes[i - 1][0].stop - boxes[i - 1][0].start)
    # Edge pixels belong to their nearest shape; keep only the ear's.
    _, (iy, ix) = ndimage.distance_transform_edt(labels == 0, return_indices=True)
    owner = labels[iy, ix]
    ear = np.where(owner == ear_id, alpha, 0)
    ys, xs = np.nonzero(ear > 0.01)
    pad = 4
    return ear[ys.min() - pad:ys.max() + pad + 1, xs.min() - pad:xs.max() + pad + 1]


def render_ear(height: int, thicken: float) -> np.ndarray:
    """Ear alpha (0..1) of the given pixel height, with smooth edges and thicker inner details."""
    ear = ear_mask_from_logo()
    work_h = height * SS
    scale = work_h / ear.shape[0]
    work_w = round(ear.shape[1] * scale)
    big = np.asarray(Image.fromarray((ear * 255).astype(np.uint8)).resize((work_w, work_h), Image.LANCZOS))
    shape = ndimage.gaussian_filter(big.astype(float) / 255, sigma=SS * 1.2) > 0.5  # smooth stair-steps
    silhouette = ndimage.binary_fill_holes(shape)
    holes = silhouette & ~shape
    if thicken > 0:
        r = thicken * work_h
        holes = ndimage.distance_transform_edt(~holes) <= r  # grow the inner line and comma
    final = (silhouette & ~holes).astype(float)
    h = final.shape[0] // SS * SS
    w = final.shape[1] // SS * SS
    return final[:h, :w].reshape(h // SS, SS, w // SS, SS).mean(axis=(1, 3))


def gradient(size: int) -> np.ndarray:
    y, x = np.mgrid[0:size, 0:size] / (size - 1)
    t = ((x + y) / 2)[..., None]  # diagonal, top-left to bottom-right
    return TOP_LEFT * (1 - t) + BOTTOM_RIGHT * t


def place(canvas_rgb: np.ndarray | None, ear: np.ndarray, size: int, center_y: float = 0.5) -> Image.Image:
    """White ear centered on a gradient (canvas_rgb) or on transparency (None)."""
    out = np.zeros((size, size, 4))
    if canvas_rgb is not None:
        out[..., :3] = canvas_rgb
        out[..., 3] = 1
    h, w = ear.shape
    y0 = round(size * center_y - h / 2)
    x0 = round(size / 2 - w / 2)
    a = ear[..., None]
    region = out[y0:y0 + h, x0:x0 + w]
    region[..., :3] = 255 * a + region[..., :3] * (1 - a)
    region[..., 3:4] = a + region[..., 3:4] * (1 - a)
    data = np.dstack([out[..., :3], out[..., 3:4] * 255]).round().clip(0, 255).astype(np.uint8)
    return Image.fromarray(data, 'RGBA')


def main():
    OUT.mkdir(parents=True, exist_ok=True)
    size = 1024

    # iOS / general icon: full-bleed gradient (iOS icons must not be transparent).
    icon = place(gradient(size), render_ear(round(size * 0.60), thicken=0.008), size)
    icon.convert('RGB').save(OUT / 'icon.png')

    # Android adaptive icon: ear inside the 66% safe zone on a transparent foreground layer.
    fg_ear = render_ear(round(size * 0.44), thicken=0.010)
    place(None, fg_ear, size).save(OUT / 'android-icon-foreground.png')
    place(None, fg_ear, size).save(OUT / 'android-icon-monochrome.png')  # Android tints this one
    Image.fromarray(gradient(size).round().astype(np.uint8), 'RGB').save(OUT / 'android-icon-background.png')

    # Android status-bar notification icon: white silhouette on transparency (Android tints it).
    note = place(None, render_ear(round(96 * 0.80), thicken=0.02), 96)
    note.save(OUT / 'notification-icon.png')

    # Splash: the white wordmark (shown on the brand blue background set in app.json).
    Image.open(BRAND / 'logo-white.png').save(OUT / 'splash-logo.png')

    # Web favicon.
    icon.convert('RGB').resize((48, 48), Image.LANCZOS).save(OUT / 'favicon.png')
    for name in ('icon.png', 'android-icon-foreground.png', 'android-icon-background.png',
                 'android-icon-monochrome.png', 'notification-icon.png', 'splash-logo.png', 'favicon.png'):
        print('wrote', OUT / name, Image.open(OUT / name).size)


if __name__ == '__main__':
    main()
