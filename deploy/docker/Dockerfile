# Konec Hry image. Builds from the prebuilt game in app/ (server, client and
# production node_modules), so the build needs no internet and no npm registry,
# only a Node.js 20+ base image with /bin/sh, chown and chmod.
#
#   docker build --build-arg BASE_IMAGE=<your node image> -t konec-hry:latest .
#
# Tested with node:22-slim. ubi9/nodejs-22-minimal works too.
ARG BASE_IMAGE=node:22-slim
FROM ${BASE_IMAGE}

LABEL name="konec-hry" \
      summary="Konec Hry - Gonna cry? LAN multiplayer curve game (Curvytron fork)" \
      io.k8s.display-name="Konec Hry" \
      io.openshift.expose-services="8020:http"

USER 0
COPY app /app
# OpenShift runs pods with a random UID in group 0: make everything readable,
# nothing writable (the server never writes to disk).
RUN chown -R 0:0 /app && chmod -R a+rX,go-w /app

USER 1001
WORKDIR /app
ENV NODE_ENV=production PORT=8020
EXPOSE 8020
# express.static('web') is relative to the working directory: keep WORKDIR /app.
CMD ["node", "bin/curvytron.cjs"]
