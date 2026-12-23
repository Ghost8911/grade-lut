# GRADE // LUT

![GRADE // LUT Screenshot](assets/screenshot.png)

Hey, this is my browser-based color grading studio powered by WebGL, wrapped in a Nothing OS-inspired industrial UI :)

## Why I made this

I built this so I could quickly drop in images or videos, test film-inspired LUTs, dial in exposure/color/grain in real time on the GPU, and check the live luma histogram in one lightweight workspace with zero installs.

## What's in here

- **Real-time WebGL Engine** — custom GLSL fragment shaders handling exposure (EV), contrast, saturation, temperature, tint, film grain, and 5 built-in LUT presets (`KODAK 2383`, `FUJI 400H`, `TEAL // ORANGE`, `MONO 01`, `PORTRA 800`)
- **Live Luma Histogram** — canvas-based histogram that updates dynamically as you grade or scrub video
- **Industrial Hardware UI** — dot-matrix backdrop, corner telemetry stamps, glass-morphism inspector drawer, Glyph LED flash feedback, and optional Web Audio click sounds
- **Fast Workflow Controls** — drag-and-drop image/video loading, click-and-hold canvas for RAW bypass, click any slider label to reset, and one-click PNG export

## How to run it locally

1. Clone the repo to your machine:
   ```bash
   git clone [https://github.com/Ghost8911/grade-lut.git](https://github.com/Ghost8911/grade-lut.git)

## AI Usage
I used Gemini to help design the Nothing OS-inspired CSS layout and telemetry UI,also used Ai to troubleshoot the errors in the code I made 
I've also used it to brainstorm ideas and add new features that are actually useful for people 
I've used ai to help make the ui easy and hassle free