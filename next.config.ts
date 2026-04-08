import type { NextConfig } from "next";
import withSerWist from "@serwist/next";

const withPWA = withSerWist({
  swSrc: "src/sw.ts",
  swDest: "public/sw.js",
  disable: process.env.NODE_ENV === "development",
});

const nextConfig: NextConfig = {};

export default withPWA(nextConfig);
