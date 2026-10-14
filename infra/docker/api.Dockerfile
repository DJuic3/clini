FROM node:20-bookworm-slim AS build
WORKDIR /app

COPY package.json package-lock.json ./
COPY packages/shared/package.json packages/shared/
COPY apps/api/package.json apps/api/
COPY apps/web-admin/package.json apps/web-admin/
COPY apps/mobile/package.json apps/mobile/
COPY apps/mobile_flutter/package.json apps/mobile_flutter/
RUN npm ci --workspace=@clini_voice_ai/shared --workspace=@clini_voice_ai/api --include-workspace-root

COPY packages/shared packages/shared
COPY apps/api apps/api
RUN npm run build:shared && npm run build:api


FROM node:20-bookworm-slim
WORKDIR /app

RUN apt-get update \
  && apt-get install -y --no-install-recommends python3 python3-venv libgomp1 \
  && rm -rf /var/lib/apt/lists/* \
  && python3 -m venv /opt/ml \
  && /opt/ml/bin/pip install --no-cache-dir \
    lightgbm==4.6.0 scikit-learn==1.6.1 numpy==2.0.2 pandas==2.3.3 joblib==1.5.3 shap==0.49.1

COPY --from=build /app/package.json ./
COPY --from=build /app/node_modules node_modules
COPY --from=build /app/packages/shared packages/shared
COPY --from=build /app/apps/api/package.json apps/api/
COPY --from=build /app/apps/api/dist apps/api/dist
COPY infra/mysql infra/mysql
COPY data data
COPY ml ml

ENV NODE_ENV=production \
    API_PORT=4000 \
    MATERNAL_MODEL_PYTHON=/opt/ml/bin/python

EXPOSE 4000
CMD ["node", "apps/api/dist/index.js"]
