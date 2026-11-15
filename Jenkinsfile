pipeline {
  agent any

  environment {
    IMAGE_BACKEND = 'ai-debate-arena-backend:local'
    IMAGE_FRONTEND = 'ai-debate-arena-frontend:local'
  }

  stages {
    stage('Checkout') {
      steps { checkout scm }
    }

    stage('Install & Build') {
      steps {
        dir('frontend') {
          sh 'npm install'
          sh 'npm run build'
        }
        dir('backend') {
          sh 'npm install'
        }
      }
    }

    stage('Docker Build') {
      steps {
        sh 'docker build -t ${IMAGE_BACKEND} ./backend'
        sh 'docker build -t ${IMAGE_FRONTEND} ./frontend'
      }
    }

    stage('Smoke (basic)') {
      steps {
        sh 'echo "Smoke check skipped: run docker compose locally for integration tests."'
      }
    }
  }
}

