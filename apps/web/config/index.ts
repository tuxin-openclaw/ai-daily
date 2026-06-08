import { defineConfig, type UserConfigExport } from "@tarojs/cli";

export default defineConfig(async () => {
  const config: UserConfigExport = {
    projectName: "ai-daily",
    date: "2026-06-08",
    designWidth: 375,
    deviceRatio: {
      375: 1,
      640: 2.34 / 2,
      750: 1,
      828: 1.81 / 2
    },
    sourceRoot: "src",
    outputRoot: "dist",
    plugins: [],
    framework: "react",
    compiler: {
      type: "webpack5",
      prebundle: {
        enable: false
      }
    },
    cache: {
      enable: false
    },
    defineConstants: {
      API_BASE_URL: JSON.stringify(process.env.VITE_API_BASE_URL || "http://localhost:8787")
    },
    mini: {
      postcss: {
        pxtransform: {
          enable: true,
          config: {}
        }
      }
    },
    h5: {
      publicPath: "/",
      staticDirectory: "static",
      devServer: {
        port: 10086,
        host: "0.0.0.0"
      },
      postcss: {
        autoprefixer: {
          enable: true,
          config: {}
        },
        pxtransform: {
          enable: false,
          config: {}
        }
      }
    }
  };
  return config;
});
