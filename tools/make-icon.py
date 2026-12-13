"""生成 MarkText 格式工具栏图标（多尺寸 .ico）。

无第三方依赖：手写 PNG 编码 + ICO 容器。
设计：蓝色圆角方块底，白色文档，文档顶部一条蓝色工具栏，栏内三个白色按钮。
"""

import os
import struct
import zlib

BG = (47, 111, 235, 255)      # #2F6FEB
DOC = (255, 255, 255, 255)
BAR = (23, 74, 178, 255)      # #174AB2 深一档，与底色区分
BTN = (255, 255, 255, 255)
LINE = (185, 198, 214, 255)   # #B9C6D6


def rounded_rect(x0, y0, x1, y1, r):
    """返回点测试函数（单位：0..1 归一化坐标）。"""
    def inside(px, py):
        if px < x0 or px > x1 or py < y0 or py > y1:
            return False
        cx = min(max(px, x0 + r), x1 - r)
        cy = min(max(py, y0 + r), y1 - r)
        dx = px - cx
        dy = py - cy
        return dx * dx + dy * dy <= r * r
    return inside


def rect(x0, y0, x1, y1):
    def inside(px, py):
        return x0 <= px <= x1 and y0 <= py <= y1
    return inside


def build_shapes():
    shapes = []
    shapes.append((rounded_rect(0.030, 0.030, 0.970, 0.970, 0.200), BG))
    shapes.append((rounded_rect(0.185, 0.135, 0.815, 0.875, 0.050), DOC))
    shapes.append((rounded_rect(0.185, 0.135, 0.815, 0.330, 0.050), BAR))
    shapes.append((rect(0.185, 0.290, 0.815, 0.335), BAR))
    for bx in (0.275, 0.437, 0.599):
        shapes.append((rounded_rect(bx, 0.190, bx + 0.062, 0.278, 0.014), BTN))
    for i, (x1, y1) in enumerate(
        [(0.755, 0.445), (0.755, 0.565), (0.640, 0.685)]
    ):
        shapes.append((rounded_rect(0.245, y1, x1, y1 + 0.048, 0.022), LINE))
    return shapes


def render(size, shapes, ss=4):
    """超采样渲染，返回 RGBA 像素列表（行优先，自上而下）。"""
    buf = bytearray(size * size * 4)
    inv = 1.0 / (size * ss)
    for y in range(size):
        for x in range(size):
            r = g = b = a = 0
            for sy in range(ss):
                py = (y * ss + sy + 0.5) * inv
                for sx in range(ss):
                    px = (x * ss + sx + 0.5) * inv
                    color = (0, 0, 0, 0)
                    for test, c in shapes:
                        if test(px, py):
                            color = c
                    r += color[0]
                    g += color[1]
                    b += color[2]
                    a += color[3]
            n = ss * ss
            i = (y * size + x) * 4
            buf[i] = r // n
            buf[i + 1] = g // n
            buf[i + 2] = b // n
            buf[i + 3] = a // n
    return buf


def png_bytes(size, rgba):
    raw = bytearray()
    for y in range(size):
        raw.append(0)
        raw.extend(rgba[y * size * 4:(y + 1) * size * 4])
    def chunk(tag, data):
        return (
            struct.pack('>I', len(data))
            + tag
            + data
            + struct.pack('>I', zlib.crc32(tag + data) & 0xFFFFFFFF)
        )
    ihdr = struct.pack('>IIBBBBB', size, size, 8, 6, 0, 0, 0)
    return (
        b'\x89PNG\r\n\x1a\n'
        + chunk(b'IHDR', ihdr)
        + chunk(b'IDAT', zlib.compress(bytes(raw), 9))
        + chunk(b'IEND', b'')
    )


def dib_bytes(size, rgba):
    header = struct.pack('<IiiHHIIiiII', 40, size, size * 2, 1, 32, 0, size * size * 4, 0, 0, 0, 0)
    xor = bytearray()
    for y in range(size - 1, -1, -1):
        row = rgba[y * size * 4:(y + 1) * size * 4]
        for x in range(size):
            r, g, b, a = row[x * 4:x * 4 + 4]
            xor.extend((b, g, r, a))
    mask_row = ((size + 31) // 32) * 4
    mask = bytes(mask_row * size)
    return header + bytes(xor) + mask


def build_ico(path, sizes):
    shapes = build_shapes()
    entries = []
    for s in sizes:
        rgba = render(s, shapes, ss=4 if s <= 64 else 2)
        # 全部使用 BMP 条目：csc.exe 的 /win32icon 解析器对 PNG 压缩条目支持不稳定
        data = dib_bytes(s, rgba)
        png = False
        entries.append((s, data))
        print('  %3dpx  %6d bytes  %s' % (s, len(data), 'PNG' if png else 'BMP'))

    out = bytearray()
    out.extend(struct.pack('<HHH', 0, 1, len(entries)))
    offset = 6 + 16 * len(entries)
    for s, data in entries:
        out.extend(
            struct.pack(
                '<BBBBHHII',
                0 if s >= 256 else s,
                0 if s >= 256 else s,
                0,
                0,
                1,
                32,
                len(data),
                offset,
            )
        )
        offset += len(data)
    for _, data in entries:
        out.extend(data)

    with open(path, 'wb') as f:
        f.write(bytes(out))
    print('已生成 %s（%d 字节）' % (path, len(out)))


def build_png(path, size):
    shapes = build_shapes()
    rgba = render(size, shapes, ss=2)
    with open(path, 'wb') as f:
        f.write(png_bytes(size, rgba))
    print('已生成 %s' % path)


if __name__ == '__main__':
    here = os.path.dirname(os.path.abspath(__file__))
    build_ico(os.path.join(here, 'app.ico'), [16, 24, 32, 48, 64, 128, 256])
    build_png(os.path.join(here, '..', 'docs', 'icon.png'), 256)
