Synthetic media made with ffmpeg for tests (no third-party content, nothing to license).
- `scrub-fixture.mp4`: 3 s, 320x180, 12 fps, H.264, every frame a keyframe (`-g 1`) so it scrubs; the frames carry a moving test pattern and a counter.
- `poster.jpg`: first frame of the video.
- `background.jpg`: generated gradient.
Regenerate with the commands in tests/support (see git history) or any ffmpeg with libx264.
