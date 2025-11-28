FROM node:24-alpine

WORKDIR /usr/src/app

COPY package.json ./

RUN yarn install --frozen-lockfile

COPY . .

RUN yarn build # --mode production

EXPOSE 3000

CMD ["node", "dist/main.js"]
