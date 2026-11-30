pipeline {
  agent any

  options {
    timeout(time: 30, unit: 'MINUTES')
    disableConcurrentBuilds()
  }

  environment {
    IMAGE_BACKEND = 'ai-debate-arena-backend:ci'
    IMAGE_FRONTEND = 'ai-debate-arena-frontend:ci'
    // Throwaway MongoDB for the database tests (one per build)
    MONGO_CONTAINER = "ada-ci-mongo-${env.BUILD_NUMBER}"
  }

  stages {
    stage('Checkout') {
      steps { checkout scm }
    }

    stage('Install') {
      parallel {
        stage('Backend deps') {
          steps { dir('backend') { sh 'npm ci' } }
        }
        stage('Frontend deps') {
          steps { dir('frontend') { sh 'npm ci' } }
        }
      }
    }

    stage('Backend tests') {
      steps {
        // Start MongoDB on a random free host port for the database tests
        sh 'docker run -d --rm --name "$MONGO_CONTAINER" -p 127.0.0.1::27017 mongo:7'
        script {
          def port = sh(script: 'docker port "$MONGO_CONTAINER" 27017/tcp | head -n1 | sed "s/.*://"', returnStdout: true).trim()
          sh """
            for i in \$(seq 1 30); do
              docker exec "\$MONGO_CONTAINER" mongosh --quiet --eval 'db.runCommand({ping:1}).ok' >/dev/null 2>&1 && break
              sleep 2
            done
          """
          dir('backend') {
            withEnv(["MONGODB_TEST_URI=mongodb://127.0.0.1:${port}"]) {
              sh 'npm test'
            }
          }
        }
      }
      post {
        always { sh 'docker rm -f "$MONGO_CONTAINER" >/dev/null 2>&1 || true' }
      }
    }

    stage('Frontend build') {
      steps { dir('frontend') { sh 'npm run build' } }
    }

    stage('Docker build') {
      steps {
        sh 'docker build -t "$IMAGE_BACKEND" ./backend'
        sh 'docker build -t "$IMAGE_FRONTEND" ./frontend'
      }
    }

    stage('Smoke test') {
      steps {
        // Bring up the whole stack and check the backend reports a healthy DB.
        // A throwaway JWT secret is generated for this run only.
        sh 'JWT_SECRET="$(openssl rand -hex 32)" RUNNER_TOKEN="$(openssl rand -hex 24)" REGISTER_LIMIT_PER_HOUR=200 docker compose -p "ada-ci-$BUILD_NUMBER" up -d --build --wait'
        sh 'curl -fsS http://localhost:3001/health'
        sh 'curl -fsS -o /dev/null http://localhost:5173/'
        // Sandbox limits for every language (fork bomb, memory, network, …)
        sh 'JWT_SECRET=ci RUNNER_TOKEN=ci-check-token-0000 docker compose -p "ada-ci-$BUILD_NUMBER" exec -T runner node test/selftest.js'
        // Browser end-to-end tests (Playwright) against the running stack
        dir('e2e') {
          sh 'npm ci'
          sh 'npx playwright install --with-deps chromium'
          sh 'E2E_COMPOSE="docker compose -p ada-ci-$BUILD_NUMBER" CI=1 npx playwright test'
        }
      }
      post {
        // compose validates JWT_SECRET even on `down`; any value works here
        always {
          junit allowEmptyResults: true, testResults: 'e2e/results.xml'
          archiveArtifacts allowEmptyArchive: true, artifacts: 'e2e/playwright-report/**, e2e/test-results/**'
          sh 'JWT_SECRET=teardown-only RUNNER_TOKEN=teardown-only-token docker compose -p "ada-ci-$BUILD_NUMBER" down -v || true'
        }
      }
    }
  }
}
