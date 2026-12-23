import { useEffect, useRef } from "react";
import { GameEngine } from "./game/GameEngine";

/**
 * LA HOTTE NOIRE : L'Ombre de la Nuit Sainte
 * Le moteur (Three.js) et l'interface (DOM) vivent dans src/game/*.
 * React ne sert ici que de point d'entrée : il monte / démonte le GameEngine.
 */
export default function App() {
  const hostRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const host = hostRef.current;
    if (!host) return;
    const engine = new GameEngine(host);
    return () => engine.dispose();
  }, []);

  return <main ref={hostRef} className="hotte-noire-host" aria-label="La Hotte Noire" />;
}
