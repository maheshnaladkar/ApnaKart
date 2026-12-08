import React, { useCallback, useEffect, useRef, useState } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";

// A horizontally scrolling row of product cards with round arrow buttons that appear
// only when there is more to see on that side.
export default function ShelfRow({ children }) {
  const ref = useRef(null);
  const [can, setCan] = useState({ left: false, right: false });

  const update = useCallback(() => {
    const el = ref.current; if (!el) return;
    setCan({ left: el.scrollLeft > 4, right: el.scrollLeft + el.clientWidth < el.scrollWidth - 4 });
  }, []);

  useEffect(() => {
    update();
    const el = ref.current; if (!el) return undefined;
    const ro = typeof ResizeObserver !== "undefined" ? new ResizeObserver(update) : null;
    ro?.observe(el);
    window.addEventListener("resize", update);
    return () => { ro?.disconnect(); window.removeEventListener("resize", update); };
  }, [update, React.Children.count(children)]);

  const go = dir => ref.current?.scrollBy({ left: dir * Math.max(200, ref.current.clientWidth * 0.8), behavior: "smooth" });
  return (
    <div className="shelfRowWrap">
      {can.left && <button type="button" className="shelfArrow left" aria-label="Previous" onClick={() => go(-1)}><ChevronLeft size={20} /></button>}
      <div className="qcRow" ref={ref} onScroll={update}>{children}</div>
      {can.right && <button type="button" className="shelfArrow right" aria-label="Next" onClick={() => go(1)}><ChevronRight size={20} /></button>}
    </div>
  );
}
