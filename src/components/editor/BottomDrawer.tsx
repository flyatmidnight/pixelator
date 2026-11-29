"use client";

import { ReactNode } from "react";

interface BottomDrawerProps {
  isFullscreen: boolean;
  children: ReactNode;
}

export function BottomDrawer({ isFullscreen, children }: BottomDrawerProps) {
  return <div className={isFullscreen ? "hidden" : "shrink-0"}>{children}</div>;
}
