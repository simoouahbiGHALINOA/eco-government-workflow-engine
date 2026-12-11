# Deployment

## Build

```powershell
npm run build
npm test
```

## Run

```powershell
npm start
```

## Container

```powershell
docker build -t eco-government-workflow-engine:local .
docker run --rm -p 4173:4173 --env-file .env.example eco-government-workflow-engine:local
```

Use a secret manager for `ECO_API_KEY`. Configure persistent storage at
`ECO_DATA_DIR` for repositories that persist state.
