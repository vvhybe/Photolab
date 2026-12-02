import { APP } from "./app";
import { Frame } from "./frame/Frame";
import { Photolab } from "./Photolab";

export function App() {
  return (
    <Frame app={APP}>
      <Photolab />
    </Frame>
  );
}
