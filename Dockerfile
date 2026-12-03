# Production image: Node server + gcc + isolate sandbox. Run with --privileged (isolate needs cgroups/namespaces).
FROM node:24-bookworm AS web
WORKDIR /app/web
COPY web/package*.json ./
RUN npm ci
COPY web/ ./
RUN npx vite build

FROM node:24-bookworm AS isolate
RUN apt-get update && apt-get install -y --no-install-recommends gcc libc6-dev make git libcap-dev libsystemd-dev libseccomp-dev pkg-config asciidoc-base ca-certificates \
 && git clone --depth 1 https://github.com/ioi/isolate.git /tmp/isolate && make -C /tmp/isolate -j install

FROM node:24-bookworm
RUN apt-get update && apt-get install -y --no-install-recommends gcc libc6-dev libcap2 libsystemd0 libseccomp2 ca-certificates && rm -rf /var/lib/apt/lists/*
COPY --from=isolate /usr/local/bin/isolate* /usr/local/bin/
COPY --from=isolate /usr/local/etc/isolate /usr/local/etc/isolate
# isolate maps sandbox uids through the 'isolate' user's subuid range
RUN useradd -r isolate && echo isolate:100000:65536 >> /etc/subuid && echo isolate:100000:65536 >> /etc/subgid && mkdir -p /var/local/lib/isolate
WORKDIR /app
COPY server/package*.json server/
RUN cd server && npm ci --omit=dev
COPY server/src server/src
COPY judge/judge.js judge/selftest.js judge/
COPY problems problems
RUN node problems/gen.js            # test data is generated from a fixed seed, not stored in git
COPY --from=web /app/web/dist web/dist
ENV PORT=3000 NODE_ENV=production
EXPOSE 3000
HEALTHCHECK --interval=30s --timeout=5s CMD node -e "fetch('http://localhost:'+process.env.PORT+'/healthz').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"
CMD ["sh", "-c", "mkdir -p /run/isolate/locks && exec node server/src/index.js"]
