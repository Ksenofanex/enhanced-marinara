# Third Party Licenses

This project incorporates code and assets from third-party projects. The following licenses apply:

## Marinara Pomodoro Timer

Audio files and related implementations are based on the Marinara Pomodoro Timer project.

**Project**: https://github.com/schmich/marinara  
**License**: MIT License  
**Copyright**: (c) 2015 Chris Schmich  

### Files derived from Marinara:
- All audio files in `/public/audio/` directory
- Audio processing algorithms in `/src/offscreen/offscreen.ts` (noise generation)
- Sound file mappings and audio service architecture

### MIT License Text:

```
The MIT License (MIT)

Copyright (c) 2015 Chris Schmich

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in
all copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN
THE SOFTWARE.
```

## Marinara for Manifest V3

This project is a fork of the Manifest V3 port of Marinara. Substantially all of
the application code in this repository descends from it, not merely individual
assets.

**Project**: https://github.com/vintageplayer/marinara  
**License**: MIT License  
**Copyright**: (c) 2018 Tomofumi Chiba  

> The copyright line above is reproduced **verbatim** from that project's LICENSE
> file and is deliberately left as-is. It names the author of the
> `chrome-extension-typescript-starter` template the port was scaffolded from,
> which the upstream never updated. MIT obliges downstream users to preserve the
> notice as published, so it is preserved here even though the Manifest V3
> porting work itself is by [vintageplayer](https://github.com/vintageplayer).
> Do not "correct" this line.

### Files derived from this project:
- The React + TypeScript application structure (`/src/options/`, `/src/phaseCompletion/`)
- The background service worker architecture (`/src/background/`)
- The Pomodoro history storage schema and its JSON/CSV export format
- The webpack build configuration (`/webpack/`)

### MIT License Text:

```
MIT License

Copyright (c) 2018 Tomofumi Chiba

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in
all copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN
THE SOFTWARE.
```

## Audio Attribution

The audio files in this project are from the original Marinara project by Chris Schmich and retain their original Creative Commons and other open source licenses as documented in the original Marinara project.