const __vite__mapDeps=(i,m=__vite__mapDeps,d=(m.f||(m.f=["assets/web-Cbm6PM0Q.js","assets/index-WXDiASSb.js","assets/index-CrwjsafU.css"])))=>i.map(i=>d[i]);
import { r as registerPlugin, t as __vitePreloadThunk } from "./index-WXDiASSb.js";
// node_modules/@capacitor/app/dist/esm/index.js
var App = registerPlugin("App", { web: () => __vitePreloadThunk(() => import("./web-Cbm6PM0Q.js").then((m) => () => new m.AppWeb()), __vite__mapDeps([0,1,2])) });
export { App };
