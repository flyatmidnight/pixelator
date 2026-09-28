export type Mask = {
  id: string;
  x: number;
  y: number;
  width: number;
  height: number;
  startTime: number;
  endTime: number;
  type?: "pixelate" | "color";
  color?: string;
  radius?: number;
  pixelSize?: number;
};

export type CropBox = {
  x: number;
  y: number;
  width: number;
  height: number;
};

export type Cut = {
  id: string;
  startTime: number;
  endTime: number;
};

export type Marker = {
  id: string;
  time: number;
};
