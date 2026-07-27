#!/usr/bin/env python3
"""
Generate every PNG the resource pack needs.

Textures are committed to the repo, but they are *generated*, not hand-drawn
binaries: re-run this script to restyle the whole pack from the palettes and
pixel maps below. No third-party dependencies - PNGs are written directly.

    python3 tools/gen_textures.py
"""

from __future__ import annotations

import pathlib
import struct
import zlib

ROOT = pathlib.Path(__file__).resolve().parent.parent
RP = ROOT / "packs" / "PlusUltra_RP"
BP = ROOT / "packs" / "PlusUltra_BP"

TRANSPARENT = (0, 0, 0, 0)


# --------------------------------------------------------------- PNG encoding


def write_png(path: pathlib.Path, rows: list[list[tuple[int, int, int, int]]]) -> None:
    height = len(rows)
    width = len(rows[0])
    raw = bytearray()
    for row in rows:
        raw.append(0)  # filter type 0 (None)
        for r, g, b, a in row:
            raw += bytes((r, g, b, a))

    def chunk(tag: bytes, data: bytes) -> bytes:
        return (
            struct.pack(">I", len(data))
            + tag
            + data
            + struct.pack(">I", zlib.crc32(tag + data) & 0xFFFFFFFF)
        )

    ihdr = struct.pack(">IIBBBBB", width, height, 8, 6, 0, 0, 0)
    blob = (
        b"\x89PNG\r\n\x1a\n"
        + chunk(b"IHDR", ihdr)
        + chunk(b"IDAT", zlib.compress(bytes(raw), 9))
        + chunk(b"IEND", b"")
    )
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_bytes(blob)


def from_art(art: list[str], palette: dict[str, tuple[int, int, int, int]]):
    """Turn a list of equal-length strings into pixel rows. '.' = transparent."""
    size = len(art)
    rows = []
    for y, line in enumerate(art):
        if len(line) != size:
            raise ValueError(f"row {y} is {len(line)} chars, expected {size}")
        rows.append([palette.get(ch, TRANSPARENT) if ch != "." else TRANSPARENT for ch in line])
    return rows


# ------------------------------------------------------------------- palettes

HERO_RED = (198, 40, 40, 255)
HERO_DARK = (110, 18, 18, 255)
HERO_GREEN = (44, 122, 82, 255)
HERO_GREEN_DK = (24, 74, 50, 255)
GOLD = (240, 190, 60, 255)
GOLD_DK = (168, 122, 26, 255)
WHITE = (240, 240, 245, 255)
GREY = (110, 112, 124, 255)
GREY_DK = (58, 60, 70, 255)
GLASS = (198, 224, 236, 210)
LIME = (86, 222, 122, 255)
PURPLE = (140, 72, 200, 255)
PURPLE_DK = (86, 40, 130, 255)
BLUE = (58, 132, 214, 255)
BLUE_DK = (30, 78, 140, 255)
BLACK = (26, 26, 32, 255)
SKIN = (232, 190, 160, 255)
CYAN = (120, 226, 232, 255)


# ------------------------------------------------------------------- item art

ITEM_ART: dict[str, tuple[list[str], dict[str, tuple[int, int, int, int]]]] = {}

ITEM_ART["hero_gauntlet"] = (
    [
        "................",
        ".....DDDD.......",
        "....DRRRRD......",
        "...DRRRRRRD.....",
        "...DRGGGGRD.....",
        "...DRGWWGRD.....",
        "...DRGGGGRD.....",
        "...DRRRRRRD.....",
        "..DRRRRRRRRD....",
        "..DRRRRRRRRD....",
        "..DRRRRRRRRD....",
        "..DRRRRRRRRD....",
        "...DKKKKKKD.....",
        "...DKKKKKKD.....",
        "....DDDDDD......",
        "................",
    ],
    {"D": HERO_DARK, "R": HERO_RED, "G": GOLD, "W": WHITE, "K": GREY_DK},
)

ITEM_ART["quirk_serum"] = (
    [
        "................",
        "......KKKK......",
        "......KGGK......",
        "......KGGK......",
        ".....GKKKKG.....",
        ".....G....G.....",
        ".....G....G.....",
        ".....G.LL.G.....",
        ".....GLLLLG.....",
        ".....GLLLLG.....",
        ".....GLWLLG.....",
        ".....GLLLLG.....",
        ".....GLLLLG.....",
        "......GLLG......",
        ".......GG.......",
        "................",
    ],
    {"K": GREY_DK, "G": GLASS, "L": LIME, "W": WHITE},
)

ITEM_ART["quirk_registry"] = (
    [
        "................",
        "..BBBBBBBBBBBB..",
        "..BPPPPPPPPPPB..",
        "..BPWWWWWWWWPB..",
        "..BPWWWWGWWWPB..",
        "..BPWWWGGGWWPB..",
        "..BPWGGGGGGGPB..",
        "..BPWWGGGGGWPB..",
        "..BPWWGGGGGWPB..",
        "..BPWGGWWWGGPB..",
        "..BPWWWWWWWWPB..",
        "..BPPPPPPPPPPB..",
        "..BBBBBBBBBBBB..",
        "...KKKKKKKKKK...",
        "................",
        "................",
    ],
    {"B": HERO_DARK, "P": HERO_RED, "W": WHITE, "G": GOLD, "K": GREY_DK},
)

ITEM_ART["hero_license"] = (
    [
        "................",
        "................",
        "..GGGGGGGGGGGG..",
        "..GWWWWWWWWWWG..",
        "..GWRRWWWWWWWG..",
        "..GWRRWWKKKKWG..",
        "..GWWWWWKKKKWG..",
        "..GWKKWWWWWWWG..",
        "..GWKKKKWWWWWG..",
        "..GWKKKKKKWWWG..",
        "..GWWWWWWWWWWG..",
        "..GGGGGGGGGGGG..",
        "................",
        "................",
        "................",
        "................",
    ],
    {"G": GOLD, "W": WHITE, "R": HERO_RED, "K": GREY},
)

ITEM_ART["capture_weapon"] = (
    [
        "................",
        "...WWW..........",
        "..WGGGW.........",
        "..WGGGGW........",
        "...WGGGGW.......",
        "....WGGGGW......",
        ".....WGGGGW.....",
        "......WGGGGW....",
        ".......WGGGGW...",
        "........WGGGGW..",
        ".........WGGGW..",
        "..........WGGW..",
        "...........WGW..",
        "...........WWW..",
        "................",
        "................",
    ],
    {"W": GREY_DK, "G": GREY},
)

ITEM_ART["support_drink"] = (
    [
        "................",
        ".....KKKKKK.....",
        ".....KWWWWK.....",
        "....KBBBBBBK....",
        "....KBGGGGBK....",
        "....KBGCCGBK....",
        "....KBGCCGBK....",
        "....KBGGGGBK....",
        "....KBBBBBBK....",
        "....KBWWWWBK....",
        "....KBBBBBBK....",
        "....KBBBBBBK....",
        "....KBBBBBBK....",
        ".....KKKKKK.....",
        "................",
        "................",
    ],
    {"K": GREY_DK, "W": WHITE, "B": BLUE_DK, "G": GOLD, "C": CYAN},
)

ITEM_ART["trigger_drug"] = (
    [
        "................",
        "............WW..",
        "...........WKW..",
        "..........WKKW..",
        ".........WPPKW..",
        "........WPPPW...",
        ".......WPPPW....",
        "......WPPPW.....",
        ".....WPPPW......",
        "....WPPPW.......",
        "...WPPPW........",
        "..WPPW..........",
        "..WPW...........",
        "..WW............",
        "..W.............",
        "................",
    ],
    {"W": GREY, "K": GREY_DK, "P": PURPLE},
)

ITEM_ART["hero_helmet"] = (
    [
        "................",
        "................",
        "....GGGGGGGG....",
        "...GGGGGGGGGG...",
        "..GGDDDDDDDDGG..",
        "..GDDDDDDDDDDG..",
        "..GDDWWDDWWDDG..",
        "..GDDWWDDWWDDG..",
        "..GDDDDDDDDDDG..",
        "..GDDDDDDDDDDG..",
        "..GDD......DDG..",
        "..GD........DG..",
        "..GG........GG..",
        "................",
        "................",
        "................",
    ],
    {"G": GOLD, "D": HERO_GREEN, "W": WHITE},
)

ITEM_ART["hero_chestplate"] = (
    [
        "................",
        "..GG........GG..",
        ".GDDG......GDDG.",
        ".GDDDGGGGGGDDDG.",
        ".GDDDDDDDDDDDDG.",
        ".GDDDDRRRRDDDDG.",
        ".GDDDDRWWRDDDDG.",
        ".GDDDDRWWRDDDDG.",
        ".GDDDDRRRRDDDDG.",
        ".GDDDDDDDDDDDDG.",
        ".GDDDDDDDDDDDDG.",
        "..GDDDDDDDDDDG..",
        "..GDDDDDDDDDDG..",
        "..GGGGGGGGGGGG..",
        "................",
        "................",
    ],
    {"G": HERO_GREEN_DK, "D": HERO_GREEN, "R": HERO_RED, "W": WHITE},
)

ITEM_ART["hero_leggings"] = (
    [
        "................",
        "..GGGGGGGGGGGG..",
        "..GDDDDDDDDDDG..",
        "..GDDDDDDDDDDG..",
        "..GDDDDDDDDDDG..",
        "..GDDDDGGDDDDG..",
        "..GDDDG..GDDDG..",
        "..GDDG....GDDG..",
        "..GDDG....GDDG..",
        "..GDDG....GDDG..",
        "..GDDG....GDDG..",
        "..GDDG....GDDG..",
        "..GGGG....GGGG..",
        "................",
        "................",
        "................",
    ],
    {"G": HERO_GREEN_DK, "D": HERO_GREEN},
)

ITEM_ART["hero_boots"] = (
    [
        "................",
        "................",
        "................",
        "..GGGG....GGGG..",
        "..GDDG....GDDG..",
        "..GDDG....GDDG..",
        "..GDDG....GDDG..",
        "..GRRG....GRRG..",
        "..GDDG....GDDG..",
        "..GDDGG..GGDDG..",
        "..GDDDG..GDDDG..",
        ".GGDDDG..GDDDGG.",
        ".GKKKKG..GKKKKG.",
        ".GGGGGG..GGGGGG.",
        "................",
        "................",
    ],
    {"G": HERO_GREEN_DK, "D": HERO_GREEN, "R": HERO_RED, "K": BLACK},
)


# ------------------------------------------------------------ armour layers


def armour_layer(width: int, height: int, base, trim, accent):
    """
    A flat 64x32 armour layer. Minecraft only samples the UV regions used by
    the humanoid armour geometry, so a banded fill reads as a clean costume.
    """
    rows = []
    for y in range(height):
        row = []
        for x in range(width):
            if y in (0, height - 1) or x in (0, width - 1):
                colour = trim
            elif (y // 4) % 3 == 0:
                colour = accent
            elif (x + y) % 16 == 0:
                colour = trim
            else:
                colour = base
            row.append(colour)
        rows.append(row)
    return rows


# ---------------------------------------------------------------- pack icons


def pack_icon(size: int, base, ring, star):
    """A simple emblem: dark field, coloured ring, four-point star."""
    rows = []
    centre = (size - 1) / 2
    for y in range(size):
        row = []
        for x in range(size):
            dx, dy = x - centre, y - centre
            dist = (dx * dx + dy * dy) ** 0.5
            spike = min(abs(dx), abs(dy)) * 3 + dist
            if dist > size * 0.47:
                row.append(TRANSPARENT)
            elif dist > size * 0.40:
                row.append(ring)
            elif spike < size * 0.30:
                row.append(star)
            else:
                row.append(base)
        rows.append(row)
    return rows


# ------------------------------------------------------------------- driver


def main() -> None:
    written = 0

    for name, (art, palette) in ITEM_ART.items():
        if len(art) != 16:
            raise ValueError(f"{name}: expected 16 rows, got {len(art)}")
        write_png(RP / "textures" / "items" / "mha" / f"{name}.png", from_art(art, palette))
        written += 1

    write_png(
        RP / "textures" / "models" / "armor" / "hero_layer_1.png",
        armour_layer(64, 32, HERO_GREEN, HERO_GREEN_DK, HERO_RED),
    )
    write_png(
        RP / "textures" / "models" / "armor" / "hero_layer_2.png",
        armour_layer(64, 32, HERO_GREEN, HERO_GREEN_DK, GOLD),
    )
    written += 2

    icon = pack_icon(128, HERO_DARK, GOLD, HERO_RED)
    write_png(RP / "pack_icon.png", icon)
    write_png(BP / "pack_icon.png", icon)
    written += 2

    print(f"wrote {written} textures")


if __name__ == "__main__":
    main()
