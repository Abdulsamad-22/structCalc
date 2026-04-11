import type { NextConfig } from "next";
import withSerWist from "@serwist/next";

const nextConfig: NextConfig = {
  turbopack: {
    root: __dirname,
  },
};

export default withSerWist({
  swSrc: "src/sw.ts",
  swDest: "public/sw.js",
  disable: process.env.NODE_ENV === "development",
})(nextConfig);
