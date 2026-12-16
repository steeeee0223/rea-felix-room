import * as THREE from "three";

import { context2d, element } from "../dom";
import { makeCanvas } from "./studio";
import type { createVhs } from "./vhs";

function drawTestCard(canvas: HTMLCanvasElement) {
  const ctx = context2d(canvas);
  const colors = [
    "#f3f2df",
    "#edd05a",
    "#72d7d1",
    "#86bd75",
    "#cf87c5",
    "#e57f70",
    "#6b8bd1",
  ];
  ctx.fillStyle = "#10242b";
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.strokeStyle = "#749b9c";
  ctx.lineWidth = 2;
  ctx.strokeRect(74, 64, 876, 640);

  ctx.fillStyle = "#f3f2df";
  ctx.font = "bold 73px monospace";
  ctx.fillText("TEST SIGNAL", 106, 161);
  ctx.font = "25px monospace";
  ctx.fillText("4:3   /   COLOR & LINE TEST", 110, 209);

  for (const [index, color] of colors.entries()) {
    ctx.fillStyle = color;
    ctx.fillRect(106 + index * 116, 246, 116, 180);
  }

  ctx.strokeStyle = "#4f7c80";
  for (let x = 106; x <= 918; x += 29) {
    ctx.beginPath();
    ctx.moveTo(x, 463);
    ctx.lineTo(x, 655);
    ctx.stroke();
  }
  for (let y = 463; y <= 655; y += 32) {
    ctx.beginPath();
    ctx.moveTo(106, y);
    ctx.lineTo(918, y);
    ctx.stroke();
  }

  ctx.strokeStyle = "#ffffff";
  ctx.lineWidth = 6;
  ctx.beginPath();
  ctx.moveTo(512, 447);
  ctx.lineTo(512, 672);
  ctx.moveTo(395, 559);
  ctx.lineTo(629, 559);
  ctx.stroke();
}

export function createTvStory(
  signal: HTMLCanvasElement,
  vhs: ReturnType<typeof createVhs>,
  screen: THREE.Mesh<THREE.BufferGeometry, THREE.MeshStandardMaterial>,
  scene: THREE.Scene,
  reset: (screenOnly?: boolean) => void,
  onToggle: () => void,
) {
  const layout = element("#tv-layout", HTMLElement);
  const modelTab = element("#tv-model-tab", HTMLAnchorElement);
  const storyTab = element("#tv-story-tab", HTMLAnchorElement);
  const panel = element("#tv-story-panel", HTMLElement);
  const controls = element("#tv-controls", HTMLElement);
  const closeup = element("#story-closeup", HTMLButtonElement);
  const resetView = element("#reset-view", HTMLButtonElement);
  const next = element("#story-next", HTMLButtonElement);
  const compare = element("#story-compare", HTMLButtonElement);
  const steps = Array.from(
    panel.querySelectorAll<HTMLButtonElement>(".crt-story-steps button"),
  );
  const notes = panel.querySelectorAll<HTMLElement>(".crt-story-note article");
  const reducedMotion = matchMedia("(prefers-reduced-motion: reduce)");

  const card = makeCanvas(signal.width, signal.height);
  drawTestCard(card);
  const playbackMaterial = screen.material;
  const storyMaterial = playbackMaterial.clone();
  storyMaterial.roughness = 0.6;
  if (storyMaterial instanceof THREE.MeshPhysicalMaterial) {
    storyMaterial.clearcoat = 0;
    storyMaterial.specularIntensity = 0.12;
  }
  const spill = new THREE.PointLight("#98dcff", 0.3, 0.85);
  new THREE.Box3().setFromObject(screen).getCenter(spill.position);
  spill.position.y -= 0.12;
  spill.position.z += 0.16;
  spill.visible = false;
  scene.add(spill);

  const uniforms = vhs.uniforms;
  let active = false;
  let chapter = 0;
  let comparing = false;
  let dirty = true;
  let chapterStart = 0;

  function select(index: number) {
    chapter = index;
    comparing = false;
    dirty = true;
    chapterStart = performance.now();
    steps.forEach((button, i) =>
      button.setAttribute("aria-pressed", String(i === chapter)),
    );
    notes.forEach((note, i) => {
      note.hidden = i !== chapter;
    });
    compare.disabled = chapter === 0;
    compare.setAttribute("aria-pressed", "false");
    next.textContent =
      chapter === steps.length - 1 ? "從原始訊號開始" : "下一層";
  }

  function setActive(open: boolean) {
    if (active === open) return;
    active = open;
    layout.toggleAttribute("data-story-active", open);
    modelTab.setAttribute("aria-selected", String(!open));
    storyTab.setAttribute("aria-selected", String(open));
    modelTab.tabIndex = open ? -1 : 0;
    storyTab.tabIndex = open ? 0 : -1;
    panel.hidden = !open;
    controls.hidden = open;
    closeup.hidden = !open;
    resetView.textContent = open ? "看完整機身" : "Reset view";
    resetView.lang = open ? "zh-Hant" : "en";
    screen.material = open ? storyMaterial : playbackMaterial;
    uniforms.T.value.image = open ? card : signal;
    uniforms.T.value.needsUpdate = true;
    if (open) {
      select(0);
    } else {
      uniforms.layers.value.set(1, 1, 1);
      uniforms.scanScale.value = 1;
      spill.visible = false;
    }
    reset(open);
    onToggle();
  }

  function exit() {
    if (!active) return;
    if (location.hash === "#crt-story") {
      const address = new URL(location.href);
      address.hash = "";
      history.replaceState(history.state, "", address);
    }
    setActive(false);
  }

  function followLocation() {
    setActive(location.hash === "#crt-story");
  }

  function selectTab(open: boolean) {
    if (active === open) return;
    const address = new URL(location.href);
    address.hash = open ? "crt-story" : "";
    history.pushState(history.state, "", address);
    setActive(open);
  }

  return {
    get active() {
      return active;
    },
    exit,
    connect() {
      steps.forEach((button, i) => {
        button.onclick = () => select(i);
      });
      next.onclick = () => select((chapter + 1) % steps.length);
      compare.onclick = () => {
        comparing = !comparing;
        dirty = true;
        compare.setAttribute("aria-pressed", String(comparing));
      };
      closeup.onclick = () => reset(true);
      for (const tab of [modelTab, storyTab]) {
        tab.addEventListener("click", (event) => {
          if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey)
            return;
          event.preventDefault();
          selectTab(tab === storyTab);
        });
        tab.addEventListener("keydown", (event) => {
          let target: HTMLAnchorElement;
          switch (event.key) {
            case "ArrowLeft":
            case "ArrowRight":
              target = tab === modelTab ? storyTab : modelTab;
              break;
            case "Home":
              target = modelTab;
              break;
            case "End":
              target = storyTab;
              break;
            case " ":
              target = tab;
              break;
            default:
              return;
          }
          event.preventDefault();
          selectTab(target === storyTab);
          target.focus();
        });
      }
      reducedMotion.addEventListener("change", () => {
        dirty = true;
      });
      window.addEventListener("hashchange", followLocation);
      window.addEventListener("popstate", followLocation);
      followLocation();
    },
    draw(time: number) {
      if (!active) return false;
      const layer = comparing ? 0 : chapter;
      const moving = layer >= 3 && !reducedMotion.matches;
      if (!dirty && !moving) return true;
      dirty = false;

      const glow = layer >= 1;
      const scanlines = layer >= 2 ? 1.45 : 0;
      const jitter = layer >= 3 ? 3.2 : 0;
      const analog = layer >= 4 ? 1 : 0;
      spill.visible = glow;
      screen.material.emissiveIntensity = glow ? 1.85 : 0.65;
      uniforms.layers.value.set(scanlines, jitter, analog);
      uniforms.scanScale.value = 0.42;
      uniforms.t.value = moving ? (time - chapterStart) / 1000 + 5 : 5;
      uniforms.g.value = analog * 0.12;
      uniforms.trk.value = jitter ? 0.6 : 0;
      uniforms.sat.value = 1;
      uniforms.us.value = 0;
      uniforms.hv.value = 0;
      uniforms.bo.value = 0;
      vhs.draw(false);
      return true;
    },
  };
}
