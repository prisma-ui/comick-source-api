module.exports = {
  apps: [
    {
      name: "comick-source-api",
      script: "dist/server.mjs",
      cwd: __dirname,
      instances: process.env.PM2_INSTANCES || 1,
      exec_mode:
        process.env.PM2_INSTANCES && Number(process.env.PM2_INSTANCES) > 1
          ? "cluster"
          : "fork",
      autorestart: true,
      watch: false,
      max_memory_restart: "256M",
      env: {
        NODE_ENV: "production",
        HOSTNAME: "0.0.0.0",
        PORT: process.env.PORT || 3000,
        CORS_ORIGIN: process.env.CORS_ORIGIN || "*",
      },
    },
  ],
};
