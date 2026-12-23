"""Draws the hills at first light behind the home page's watches: python3 scripts/scene.py (needs numpy and Pillow)."""
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw, ImageFilter

IMAGES = Path(__file__).resolve().parent.parent / 'assets/img'


def noise(rng, width, octaves, rough):
    line = np.zeros(width)
    for octave in range(octaves):
        points = rng.uniform(-1, 1, 3 + 2 ** (octave + 1))
        at = np.linspace(0, len(points) - 1.001, width)
        whole, part = at.astype(int), at % 1
        part = part * part * (3 - 2 * part) if octave < 3 else part
        line += (points[whole] * (1 - part) + points[whole + 1] * part) * rough ** octave
    return line


def colour(hex_):
    return np.array([int(hex_[i:i + 2], 16) for i in (0, 2, 4)], dtype=np.float32)


def blend(stops, at):
    places, colours = zip(*stops)
    return np.stack([np.interp(at, places, [colour(c)[i] for c in colours]) for i in range(3)], axis=-1)


def runner(size, step):
    """A runner seen from the side, heading right, as a mask with the head's place."""
    big = 8
    image = Image.new('L', (size * big, size * big))
    draw = ImageDraw.Draw(image)
    unit = size * big / 100

    def limb(points, *widths):
        for (a, b), width in zip(zip(points, points[1:]), widths):
            draw.line([(a[0] * unit, a[1] * unit), (b[0] * unit, b[1] * unit)], fill=255, width=int(width * unit))
        for i, (x, y) in enumerate(points):
            r = widths[min(i, len(widths) - 1)] * unit / 2
            draw.ellipse([x * unit - r, y * unit - r, x * unit + r, y * unit + r], fill=255)

    limb([(50, 53), (55, 41), (58, 27)], 11, 13)             # body, leaning in
    limb([(58, 27), (61, 19)], 5)                            # neck
    draw.ellipse([(56 * unit), (7 * unit), (69 * unit), (22 * unit)], fill=255)
    limb([(51, 53), (66, 62), (62, 78), (68, 80)], 9, 6.5, 4)      # front leg, knee up
    limb([(49, 53), (41, 70), (24, 78), (22, 85)], 9.5, 6.5, 4)    # back leg, pushing off
    limb([(58, 28), (46, 38), (54, 47)] if step else [(58, 28), (45, 36), (38, 45)], 5.5, 4.5)
    limb([(58, 28), (67, 40), (77, 33)], 5.5, 4.5)
    return image.resize((size, size), Image.LANCZOS)


def scene(width, height, horizon, sun, seed, people, ridges=7):
    rng = np.random.default_rng(seed)
    y, x = np.mgrid[0:height, 0:width].astype(np.float32)
    down = y / height
    picture = blend([(0, '050b1c'), (horizon * .35, '0b2450'), (horizon * .7, '2465ad'), (horizon * .92, '8cc4ec'), (horizon, 'ffe3c4')], down)
    away = np.hypot((x - sun * width) / width, (y - horizon * height * .97) / width)
    for reach, strength, tint in ((.5, .5, '5fb4ff'), (.2, .75, 'ffd9ae'), (.07, .9, 'fff6e6')):
        picture += (colour(tint) - picture) * (np.exp(-(away / reach) ** 2) * strength)[..., None]
    stars = (rng.random((height // 2, width // 2)) > .99975).repeat(2, 0).repeat(2, 1)
    picture += (stars * np.clip(.55 - down / horizon, 0, 1) * 200)[..., None]

    columns = np.arange(width)
    for i in range(ridges):
        near = i / (ridges - 1)
        base = height * (horizon + (1.02 - horizon) * near ** 1.5 * .72 - .015)
        tall = min(height, width * .62) * (.055 + .05 * near)
        top = base - tall * noise(rng, width, 9, .5) - tall * .4
        ink = blend([(0, '6ea6d6'), (.3, '2f6cae'), (.6, '123a72'), (.85, '08192f'), (1, '040a14')], np.array([near]))[0]
        edge = np.clip(y - top[None, :] + .5, 0, 1)
        depth = np.clip((y - top[None, :]) / (height * .16), 0, 1)
        mist = (1 - near) ** 1.3 * .75 * depth
        glow = np.exp(-((columns - sun * width) / (width * .33)) ** 2) * (1 - near) ** 1.1
        face = ink * (1 - mist[..., None]) + colour('b9dcf5') * mist[..., None]
        face = face + (colour('ffcf9e') - face) * (glow[None, :] * (.55 - .2 * depth))[..., None]
        rim = np.exp(-((y - top[None, :]) / 2.2) ** 2) * glow[None, :] * .8
        face = face + (colour('fff0dc') - face) * rim[..., None]
        picture = picture * (1 - edge[..., None]) + face * edge[..., None]
        if i == ridges - 2:
            ground = top

    # The runners, on the skyline of the ridge before the last, against the mist
    for at, size, step in people:
        size = int(size * height)
        mask = runner(size, step)
        left = int(at * width - size / 2)
        foot = int(np.median(ground[left + size // 5:left + size * 4 // 5]) - size * .82)
        lamp = np.hypot(x - (left + size * .71), y - (foot + size * .13))
        beam = np.exp(-(lamp / (size * .3)) ** 2) * .32 + np.exp(-(lamp / (size * .05)) ** 2)
        body = np.zeros((height, width), dtype=np.float32)
        body[foot:foot + size, left:left + size] = np.asarray(mask, dtype=np.float32)[:height - foot] / 255
        picture = picture * (1 - body[..., None]) + colour('050d1b') * body[..., None]
        picture += (colour('fff3d8') - picture) * np.clip(beam, 0, 1)[..., None] * .85
    picture += rng.normal(0, 1.6, (height, width, 1))
    return Image.fromarray(np.clip(picture, 0, 255).astype(np.uint8))


if __name__ == '__main__':
    tall = scene(1200, 1500, .44, .7, 3, [(.74, .088, True)])
    tall.save(IMAGES / 'dawn-1200.webp', quality=82)
    tall.resize((700, 875), Image.LANCZOS).save(IMAGES / 'dawn-700.webp', quality=80)
    wide = scene(1800, 900, .5, .74, 12, [(.72, .13, True)])
    wide.save(IMAGES / 'dawn-wide.webp', quality=80)
