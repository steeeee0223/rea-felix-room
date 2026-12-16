import { loadChannel, type ChannelModule } from "../devices/runtime";
import { context2d } from "../dom";

for (const player of document.querySelectorAll<HTMLElement>(
  "[data-tape-preview]",
)) {
  const id = player.dataset.tapePreview;
  const canvas = player.querySelector("canvas");
  const button = player.querySelector("button");
  const status = player.querySelector<HTMLElement>("[role=status]");
  if (!id || !canvas || !button || !status) continue;
  const title = canvas.getAttribute("aria-label") ?? id;
  let channel: ReturnType<ChannelModule["default"]["mount"]> | undefined;
  let animation: number | undefined;
  let lastFrame: number | undefined;

  function paint(time: number) {
    if (!channel) return;
    const elapsed = lastFrame === undefined ? 0 : time - lastFrame;
    lastFrame = time;
    try {
      channel.frame(time, Math.min(elapsed, 100));
      animation = requestAnimationFrame(paint);
    } catch (error) {
      console.warn("Tape preview could not render", error);
      pause();
      channel.stop();
      channel = undefined;
      showError();
    }
  }

  function setButton(playing: boolean) {
    if (!button) return;
    button.textContent = playing ? "暫停" : "播放";
    button.setAttribute("aria-label", `${button.textContent} ${title}`);
  }

  function pause() {
    if (animation !== undefined) cancelAnimationFrame(animation);
    animation = undefined;
    lastFrame = undefined;
    channel?.input?.({ type: "stop" });
    setButton(false);
  }

  function showError() {
    if (!status) return;
    status.hidden = false;
    status.textContent = "動畫無法播放，請再試一次。";
  }

  const toggle = async () => {
    if (animation !== undefined) {
      pause();
      return;
    }
    status.hidden = true;
    button.disabled = true;
    try {
      channel ??= (await loadChannel(id)).default.mount({
        canvas,
        ctx: context2d(canvas),
        width: canvas.width,
        height: canvas.height,
        audio: null,
      });
      channel.input?.({ type: "play" });
      setButton(true);
      animation = requestAnimationFrame(paint);
    } catch (error) {
      console.warn("Tape preview could not load", error);
      showError();
    } finally {
      button.disabled = false;
    }
  };

  button.hidden = false;
  button.onclick = () => void toggle();
}
