# Oils for Unix Demo

[Live demo](https://possiblyashrub.github.io/oils-for-unix-demo/).

This is a web-based demo for the [YSH and OSH shells](https://oils.pub/). Run
Alpine Linux with YSH in your browser using [unkernel](https://unkernel.dev/).

## Local Development

Requires Node.js >= 24, `ysh`, and `zig` (for cross-compiling `oils-for-unix` to
`aarch64-linux-musl`).

```sh
npm install
npm run dev     # builds assets into public/ and starts Vite
npm run build   # builds production bundle into dist/
npm test        # runs Node + unkernel smoke tests
npm run test:e2e
```

## License

All the code for this project has been released under the MIT license. See
[LICENSE](./LICENSE) for details.
