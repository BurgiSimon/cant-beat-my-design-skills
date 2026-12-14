// #departure — placeholder by the foundation; DEPARTURE replaces it (the board, the hero text, the live board).
// What it already does, and what the board must keep doing: when the board has lifted (or there is no board), remove
// html.board, add html.is-boarded, set sessionStorage wend:boarded and emit("boarded").
import { emit, store } from "./core.js";

export default function init(root, env) {
  const h = document.documentElement;
  const boarded = () => {
    h.classList.remove("board");
    h.classList.add("is-boarded");
    store.set("boarded", "1");
    emit("boarded");
  };
  if (h.classList.contains("board") && env.sky) env.sky.ready.then(boarded, boarded);
  else boarded();
}
