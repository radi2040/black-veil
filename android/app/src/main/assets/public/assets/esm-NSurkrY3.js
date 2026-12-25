const __vite__mapDeps=(i,m=__vite__mapDeps,d=(m.f||(m.f=["assets/web-B4WHVlqK.js","assets/index-CRY_I-9x.js","assets/index-BnuP0Iq8.css"])))=>i.map(i=>d[i]);
import { r as registerPlugin, t as __vitePreloadThunk } from "./index-CRY_I-9x.js";
// node_modules/@capacitor/app/dist/esm/index.js
var App = registerPlugin("App", { web: () => __vitePreloadThunk(() => import("./web-B4WHVlqK.js").then((m) => () => new m.AppWeb()), __vite__mapDeps([0,1,2])) });
export { App };
