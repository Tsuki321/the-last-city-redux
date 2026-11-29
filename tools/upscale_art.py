import argparse
from pathlib import Path

import numpy as np
from PIL import Image
import torch
from torch import nn


SCALE = 4
TILE_SIZE = 384
# The network has 34 convolutions with 3×3 kernels. This overlap keeps tile edges seamless.
TILE_PADDING = 34


class ArtUpscaler(nn.Module):
    """SRVGGNetCompact architecture for the official Real-ESRGAN general x4v3 weights."""

    def __init__(self):
        super().__init__()
        layers = [nn.Conv2d(3, 64, 3, padding=1), nn.PReLU(64)]
        for _ in range(32):
            layers.extend((nn.Conv2d(64, 64, 3, padding=1), nn.PReLU(64)))
        layers.append(nn.Conv2d(64, 3 * SCALE**2, 3, padding=1))
        self.body = nn.Sequential(*layers)

    def forward(self, pixels):
        detail = nn.functional.pixel_shuffle(self.body(pixels), SCALE)
        return detail + nn.functional.interpolate(pixels, scale_factor=SCALE, mode='nearest')


@torch.inference_mode()
def upscale(model, source):
    width, height = source.size
    result = Image.new('RGB', (width * SCALE, height * SCALE))
    for top in range(0, height, TILE_SIZE):
        for left in range(0, width, TILE_SIZE):
            right = min(left + TILE_SIZE, width)
            bottom = min(top + TILE_SIZE, height)
            padded_left = max(0, left - TILE_PADDING)
            padded_top = max(0, top - TILE_PADDING)
            tile = source.crop((padded_left, padded_top, min(width, right + TILE_PADDING),
                                min(height, bottom + TILE_PADDING)))
            pixels = torch.from_numpy(np.array(tile)).permute(2, 0, 1).unsqueeze(0)
            pixels = pixels.to(dtype=torch.float32, memory_format=torch.channels_last).div_(255)
            high_res = model(pixels)[0, :, (top - padded_top) * SCALE:(bottom - padded_top) * SCALE,
                                     (left - padded_left) * SCALE:(right - padded_left) * SCALE]
            rgb = high_res.clamp(0, 1).mul(255).round().to(torch.uint8).permute(1, 2, 0).numpy()
            result.paste(Image.fromarray(rgb), (left * SCALE, top * SCALE))
    return result


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument('weights', type=Path)
    parser.add_argument('source', type=Path)
    parser.add_argument('destination', type=Path)
    parser.add_argument('--shard', type=int, required=True)
    parser.add_argument('--shards', type=int, required=True)
    args = parser.parse_args()

    torch.set_num_threads(4)
    torch.set_num_interop_threads(1)
    model = ArtUpscaler().eval().to(memory_format=torch.channels_last)
    weights = torch.load(args.weights, map_location='cpu', weights_only=True)
    model.load_state_dict(weights['params_ema'] if 'params_ema' in weights else weights['params'])

    sources = []
    for path in sorted(args.source.glob('*.webp')):
        with Image.open(path) as image:
            sources.append((image.width * image.height, path))
    for multiplier in (2, 4):
        (args.destination / f'{multiplier}x').mkdir(parents=True, exist_ok=True)

    paths = sorted(sources, reverse=True)[args.shard::args.shards]
    if not paths:
        raise ValueError(f'No artwork assigned to shard {args.shard}')
    for _, path in paths:
        with Image.open(path) as original:
            source = original.convert('RGB')
        enhanced = upscale(model, source)
        # Keep a little of the original texture, especially the lettering on the cover.
        reference = source.resize(enhanced.size, Image.Resampling.LANCZOS)
        enhanced = Image.blend(reference, enhanced, 0.7 if path.stem == 'cover' else 0.9)
        enhanced.save(args.destination / '4x' / path.name, quality=90, method=4)
        reduced = enhanced.resize((source.width * 2, source.height * 2), Image.Resampling.LANCZOS)
        reduced.save(args.destination / '2x' / path.name, quality=88, method=4)
        print(f'{path.name}: {source.width}×{source.height} → {enhanced.width}×{enhanced.height}', flush=True)


if __name__ == '__main__':
    main()
