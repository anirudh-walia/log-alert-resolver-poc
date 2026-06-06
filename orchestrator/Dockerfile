FROM node:22-alpine
RUN apk add --no-cache git
WORKDIR /app
COPY package.json ./
RUN npm install
COPY tsconfig.json config.yaml ./
COPY src ./src
RUN npm run build
RUN mkdir -p /app/data
EXPOSE 8787
CMD ["npm", "start"]
