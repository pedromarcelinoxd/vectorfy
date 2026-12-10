# Vectorfy

Vectorize PNG, JPG, WEBP, GIF, BMP and AVIF images entirely in your browser. No upload, no account, no watermark.

- **Five outputs:** SVG, PDF, EPS, DXF and high-resolution PNG.
- **Made for cutting:** the DXF (R12, one layer per color) uses true CIRCLE, ARC and LINE entities, or closed polylines if your machine prefers them. Size the result in millimeters or inches, and switch to outline only for laser, vinyl and CNC.
- **Trace settings:** engine, number of colors, detail, speck size, background removal, black and white, and stroke detection.
- **Batch:** drop several files and download them all as one .zip.

Tracing runs in a Web Worker with [Inkvec](https://github.com/logolabs/inkvec) (Apache-2.0). Every export is written in the page.

**Status:** v1.0.0, live at https://vectorfy-app.vercel.app.

## Credits

Vectorfy started as a fork of [svgify](https://github.com/icaromol/svgify) by icaromol (MIT).

## Contributing

See [CONTRIBUTING.md](CONTRIBUTING.md). Security reports go through [SECURITY.md](SECURITY.md). By taking part you agree to the [Code of Conduct](CODE_OF_CONDUCT.md).

## License

[MIT](LICENSE)
