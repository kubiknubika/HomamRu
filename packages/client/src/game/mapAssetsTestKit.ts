import type * as Phaser from "phaser";

export function sceneWith(keys: string[]) {
  const parts: string[] = [];
  const ellipses: Array<{ color: number | undefined; alpha: number | undefined }> = [];
  const make = (name: string) => {
    parts.push(name);
    const node = {
      setDisplaySize: (width: number, height: number) => {
        parts.push(`size:${width}x${height}`);
        return node;
      },
      setStrokeStyle: () => node,
      setAngle: () => node,
      setOrigin: () => node,
    };
    return node;
  };
  const scene = {
    textures: { exists: (key: string) => keys.includes(key) },
    add: {
      image: (_x: number, _y: number, key: string) => make(key),
      ellipse: (
        _x: number,
        _y: number,
        _width: number,
        _height: number,
        color?: number,
        alpha?: number,
      ) => {
        ellipses.push({ color, alpha });
        return make("ellipse");
      },
      rectangle: () => make("rectangle"),
      circle: () => make("circle"),
      triangle: () => make("triangle"),
      text: (_x: number, _y: number, text: string) => make(`text:${text}`),
      container: () => make("container"),
    },
  } as unknown as Phaser.Scene;
  return { scene, parts, ellipses };
}
