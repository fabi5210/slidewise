# Slidewise is a static site, so there is no build step: nginx just serves the files.
FROM nginxinc/nginx-unprivileged:stable-alpine

COPY nginx.conf /etc/nginx/conf.d/default.conf
COPY slidewise/index.html /usr/share/nginx/html/
COPY slidewise/assets /usr/share/nginx/html/assets
COPY slidewise/css /usr/share/nginx/html/css
COPY slidewise/js /usr/share/nginx/html/js
COPY slidewise/vendor /usr/share/nginx/html/vendor

EXPOSE 8080

HEALTHCHECK --interval=30s --timeout=3s CMD wget -q -O /dev/null http://127.0.0.1:8080/ || exit 1
