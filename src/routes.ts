import { route } from "@react-router/dev/routes";

export default [
  route(":game/convars", "./routes/convars.tsx"),
  route(":game/panorama", "./routes/panorama.tsx"),
  route(":game/panorama/:module/:name", "./routes/panorama.tsx", { id: "panorama-panel" }),
  route(":game?/:module?/:scope?", "./routes/schemas.tsx"),
];
