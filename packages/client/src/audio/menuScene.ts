import * as Phaser from "phaser";
import { createAudio, preloadAudio } from "./audio.ts";

/** Обычная сцена без объектов: стартовое меню тоже может проигрывать музыку. */
export class MenuScene extends Phaser.Scene {
  constructor() {
    super("menu-audio");
  }
  preload(): void {
    preloadAudio(this, ["menu"]);
  }
  create(): void {
    const audio = createAudio(this);
    audio.setMusic("menu");
    this.events.once(Phaser.Scenes.Events.DESTROY, audio.destroy);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, audio.destroy);
  }
}
