FROM node:20-alpine
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --omit=dev
COPY . .
ENV PORT=3000 DATA_DIR=/app/data
RUN mkdir -p /app/data/faces_pending /app/data/faces_ok
VOLUME ["/app/data"]
EXPOSE 3000
CMD ["node", "server.js"]
