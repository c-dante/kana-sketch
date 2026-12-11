import { render } from "preact";
import { App } from "./app";
import { applySettings, loadSettings } from "./settings";
import "./styles.css";

const root = document.getElementById("app");
if (!root) throw new Error('index.html must contain <div id="app">');
applySettings(loadSettings());
render(<App />, root);
