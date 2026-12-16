# ShipFast: Three-Tier Containerization & CI/CD

A production-oriented containerization and deployment implementation for a three-tier application using Docker, Docker Compose, GitHub Actions, Docker Hub and AWS EC2.

## Project Overview

ShipFast is a three-tier application consisting of a frontend, backend API and MySQL database. The application is containerized and deployed to AWS EC2 through an automated GitHub Actions CI/CD pipeline.

The objective is to create smaller and more secure container images, maintain persistent database storage, automate image publishing and deployment, and support recovery from a failed release.

## Project Links

| Resource | Link |
|---|---|
| GitHub Repository | https://github.com/Bhabotos/module-10-three-tier-docker-project |
| Backend Docker Hub | https://hub.docker.com/r/bhabotosdev/three-tier-backend |
| Frontend Docker Hub | https://hub.docker.com/r/bhabotosdev/three-tier-frontend |
| Production Application | http://15.206.89.202 |
| GitHub Actions | https://github.com/Bhabotos/module-10-three-tier-docker-project/actions |

## Technology Stack

- Docker and Docker Compose
- Node.js 24 and Express
- Nginx Unprivileged
- MySQL 8.4
- GitHub Actions
- Docker Buildx and GitHub Actions cache
- Docker Hub
- AWS EC2 (Ubuntu)
- Bash and PowerShell

## Architecture

```mermaid
flowchart TD
    DEV[Developer]
    GH[GitHub Repository - main]
    CI[GitHub Actions CI]
    HUB[Docker Hub]
    CD[GitHub Actions Deploy Job]
    EC2[AWS EC2]
    FE[Frontend - Nginx]
    BE[Backend - Express API]
    DB[(MySQL 8.4)]
    VOL[(Persistent MySQL Volume)]

    DEV --> GH
    GH --> CI
    CI -->|Build and push SHA-tagged images| HUB
    CI -->|After successful build| CD
    CD -->|SSH deployment| EC2
    HUB -->|Pull exact commit-tagged images| EC2
    EC2 --> FE
    FE -->|/api requests| BE
    BE --> DB
    DB --> VOL
```

### Application Request Flow

1. Users access the application through the EC2 public IP.
2. Nginx serves the frontend.
3. Frontend API requests are routed through Nginx to the backend.
4. The backend communicates with MySQL using the private Docker network.
5. MySQL stores application data in a named persistent volume.

MySQL does not publish its database port to the public host network.

## Repository Structure

```text
three-tier-docker-project/
│
├── backend/
│   ├── Dockerfile
│   ├── .dockerignore
│   ├── package.json
│   ├── package-lock.json
│   └── server.js
│
├── frontend/
│   ├── Dockerfile
│   ├── .dockerignore
│   ├── index.html
│   ├── app.js
│   └── nginx.conf
│
├── database/
│   └── init.sql
│
├── monitoring/
│   └── prometheus.yml
│
├── evidence/
│   ├── task-2/
│   ├── task-3/
│   └── task-4/
│
├── .github/
│   └── workflows/
│       └── ci.yml
│
├── docker-compose.yml
├── .gitignore
└── README.md
```

## Task 1: Secure and Optimized Docker Images

### Backend Dockerfile

The backend uses a multi-stage Docker build.

The dependency stage installs production dependencies using `npm ci --omit=dev`. The runtime stage copies only the required application files and production dependencies.

The container runs using the non-root `node` user.

### Frontend Dockerfile

The frontend uses the unprivileged Nginx Alpine image.

It runs Nginx as a non-root user and serves the static application on port 8080 inside the container.

### Image Size Comparison

The following values were measured during the local image optimization exercise.

| Image | Before | After | Reduction |
|---|---:|---:|---:|
| Backend | 285 MB | 255 MB | 10.53% |
| Frontend | 93.7 MB | 81.6 MB | 12.90% |
| Combined | 378.7 MB | 336.6 MB | 11.12% |

**Total image storage reduction: 42.1 MB.**

### Question 1.1: Why use multi-stage builds?

Multi-stage builds separate the build-time environment from the runtime environment.

The final backend image contains only production dependencies and the required application files. The frontend runtime image contains the static application and the unprivileged Nginx server.

This approach reduces image size, avoids unnecessary build tools in production and reduces the potential attack surface. It also improves image transfer and deployment efficiency.

Both final runtime images were verified to run as non-root users.

## Task 2: Docker Compose

The application uses three services:

| Service | Image | Purpose |
|---|---|---|
| Frontend | Custom Nginx image | Serves frontend and proxies API requests |
| Backend | Custom Node.js image | Handles application API |
| Database | MySQL 8.4 | Stores application data |

### Key Configuration

- A private Docker bridge network connects all three services.
- Only the frontend publishes a host port.
- MySQL uses a named persistent volume.
- Backend waits for the database health check.
- Every service has a health check.
- Database credentials are provided through an untracked `.env` file.
- Containers use an appropriate restart policy.

### Question 2.1: What happens after `docker compose down -v`?

The `-v` option removes Compose-managed named and anonymous volumes along with the containers and network.

If the MySQL volume is deleted, the database starts with a new empty data directory. Data that existed only in the previous volume is lost.

For normal redeployment, `docker compose down` should be used without `-v` when database data must be preserved.

A named volume protects data from ordinary container replacement, but it is not a substitute for a tested backup and restore process.

**Note:** This describes the expected Docker behavior. A destructive volume-deletion experiment should only be claimed as completed if it was separately demonstrated using disposable test data.

## Task 3: GitHub Actions CI Pipeline

The CI workflow is triggered by pushes and pull requests targeting `main`.

### CI Workflow

1. Checkout the source code.
2. Configure Docker Buildx.
3. Authenticate to Docker Hub using GitHub Secrets.
4. Generate image tags.
5. Build and push the backend image.
6. Build and push the frontend image.
7. Use GitHub Actions cache for Docker build layers.

Both images receive:

- `latest` for the default branch.
- `sha-<full-commit-sha>` for immutable commit-based identification.

### Docker Hub Repositories

- Backend: `bhabotosdev/three-tier-backend`
- Frontend: `bhabotosdev/three-tier-frontend`

### Question 3.1: Why use full commit SHA tags?

A full Git commit SHA provides a traceable reference between source code, Docker images and the deployed release.

EC2 pulls the image generated by the successful CI build instead of building the source code again. This ensures that the tested image is the image deployed to production.

It also makes it possible to identify and restore a previous known-good release.

### Question 3.2: Build caching and pipeline duration

Docker Buildx cache is configured using:

- `cache-from: type=gha`
- `cache-to: type=gha,mode=max`

The Dockerfiles also copy dependency manifests before application source files to support layer reuse.

Measured GitHub Actions Run #5:

| Job | Duration |
|---|---:|
| Build and Push Docker Images | 37 seconds |
| Deploy to AWS EC2 | 19 seconds |
| Combined job durations | 56 seconds |
| Complete workflow | 1 minute 2 seconds |

These measurements represent the successful workflow run for commit `a19dcf1`.

A comparable cache-disabled baseline was not recorded. Therefore, a percentage improvement from caching is not claimed.

## Task 4: AWS EC2 Deployment and Automatic Rollback

### Deployment Environment

| Component | Configuration |
|---|---|
| Cloud Provider | AWS |
| Region | ap-south-1 |
| Instance | t3.small |
| Operating System | Ubuntu 26.04 |
| Deployment Directory | `/opt/shipfast` |
| Public Application | http://15.206.89.202 |

### Deployment Process

The GitHub Actions deploy job depends on the successful completion of the build-and-push job.

After a successful build:

1. GitHub Actions connects to EC2 using SSH.
2. The deployment script receives the full commit SHA.
3. EC2 updates `IMAGE_TAG`.
4. Docker Compose pulls the matching images from Docker Hub.
5. The services are recreated.
6. Frontend and backend health checks are performed.
7. The deployed SHA is saved after successful verification.

EC2 does not build application images.

### Automated Rollback

The deployment script maintains the previously deployed SHA in `.current-image-tag`.

When a deployment fails, it restores the previous `IMAGE_TAG`, pulls the previous images, recreates the services and checks application health.

### Question 4.1: Controlled failure and recovery

A controlled failure demonstration was performed by providing a syntactically valid but nonexistent image tag:

```bash
/opt/shipfast/deploy.sh sha-0000000000000000000000000000000000000000
```

Docker Hub could not resolve the backend image reference.

The deployment script detected the image pull failure and initiated rollback.

The previous release was restored:

```text
sha-fcca16a187c4681ccdab225c8f7478752494fd81
```

The rollback output confirmed:

```text
Frontend and backend are healthy.
Rollback successful: sha-fcca16a187c4681ccdab225c8f7478752494fd81
```

Post-rollback verification confirmed:

- Frontend HTTP status: 200
- Backend API: healthy
- Database: connected
- Backend container: healthy
- Frontend container: healthy
- Database container: healthy

This was a controlled deployment-script failure test using an unavailable image tag. It was not a failed GitHub Actions workflow run.

### Question 4.2: Build once, deploy the same image everywhere

The CI pipeline builds the frontend and backend images once and publishes them to Docker Hub with full commit SHA tags.

EC2 pulls those exact image tags and runs them through Docker Compose.

Rebuilding on EC2 could produce different results due to changes in dependencies, build tools or environment configuration.

Using the same CI-generated image makes deployment reproducible, traceable and easier to roll back.

## Task 5: Reflection Report

### ShipFast: VM versus Container Deployment

The traditional VM-based deployment approach generally requires installing and configuring runtime dependencies, copying application files, configuring services and restarting the application. A measured deployment duration for the previous VM-based approach was not available, so I cannot provide a numerical before-and-after comparison.

The container-based deployment separates the application into frontend, backend and database services. GitHub Actions builds and publishes the images, and EC2 pulls the exact commit-tagged images. In the measured successful GitHub Actions run, the build-and-push job took 37 seconds and the EC2 deployment job took 19 seconds. The complete workflow took 1 minute 2 seconds. These figures represent the recorded workflow execution, not a controlled comparison with a previous VM deployment.

The EC2 resource snapshot showed frontend CPU usage of 0.00% and memory usage of 4.273 MiB, backend CPU usage of 20.19% and memory usage of 22.01 MiB, and MySQL CPU usage of 0.46% and memory usage of 468.9 MiB. The host had 1.9 GiB RAM, 894 MiB available memory and 2.5 GB available root disk space, with 63% disk utilization. These are point-in-time observations, not guaranteed capacity figures.

The container approach improves deployment consistency and release traceability. However, a faulty application release, incompatible database migration, expired secret, Docker Hub outage, EC2 failure, disk exhaustion or incorrect health check can still interrupt the service. The named MySQL volume protects against ordinary container replacement but does not provide backup protection.

If I had one more week, I would implement automated MySQL backups and test the restore process. This would improve data recovery capability beyond the application rollback mechanism.

## Operational Considerations and Security

- Real environment variables are stored in an untracked `.env` file.
- Docker Hub and EC2 credentials are stored in GitHub Secrets.
- `.env` files and local dependencies are excluded through `.gitignore` and `.dockerignore`.
- MySQL is not publicly exposed.
- Application containers use non-root runtime identities.
- The EC2 deployment script validates commit-tag formats and performs health verification.
- The previous known-good image tags are retained for rollback.

A production deployment should also use regularly rotated credentials, least-privilege deployment access, tested database backups and monitoring.

## Evidence Gallery

All implementation screenshots are available in the repository.

### Task 1: Docker Image Optimization

1. [Backend Optimized Dockerfile](evidence/task-1/01-backend-optimized-dockerfile.png)
2. [Frontend Optimized Dockerfile](evidence/task-1/02-frontend-optimized-dockerfile.png)
3. [Image Size Comparison](evidence/task-1/03-image-size-before-after.png)
4. [Backend Non-root Verification](evidence/task-1/04-backend-non-root-verification.png)
5. [Frontend Non-root Verification](evidence/task-1/05-frontend-non-root-verification.png)
6. [Backend Health Check](evidence/task-1/06-backend-health-check.png)
7. [Frontend HTTP 200](evidence/task-1/07-frontend-http-200.png)
8. [Frontend Backend API Integration](evidence/task-1/08-frontend-backend-api-integration.png)

### Task 2: Docker Compose

1. [Compose Configuration](evidence/task-2/01-compose-configuration.png)
2. [Compose Deployment](evidence/task-2/02-compose-deployment.png)
3. [All Containers Healthy](evidence/task-2/03-all-containers-healthy.png)
4. [Frontend HTTP 200](evidence/task-2/04-frontend-http-200.png)
5. [Backend API Health](evidence/task-2/05-backend-api-health.png)
6. [MySQL Volume Persistence](evidence/task-2/06-mysql-volume-persistence.png)
7. [Additional Container Health](evidence/task-2/07-all-containers-healthy.png)

### Task 3: GitHub Actions CI Pipeline

1. [GitHub Actions Workflow Success](evidence/task-3/01-github-actions-workflow-success.png)
2. [Backend Docker Hub Tags](evidence/task-3/02-backend-docker-hub-tags.png)
3. [Frontend Docker Hub Tags](evidence/task-3/03-frontend-docker-hub-tags.png)

### Task 4: AWS EC2 Deployment and Rollback

1. [EC2 Public IP Application](evidence/task-4/04-ec2-public-ip-application.png)
2. [EC2 Docker Containers](evidence/task-4/05-ec2-docker-ps.png)
3. [EC2 API Health](evidence/task-4/06-ec2-api-health.png)
4. [EC2 Task API](evidence/task-4/07-ec2-task-api.png)
5. [EC2 Database Records](evidence/task-4/08-ec2-database-records.png)
6. [GitHub Actions CI/CD Success](evidence/task-4/09-github-actions-cicd-success.png)
7. [EC2 Deployed Commit SHA](evidence/task-4/10-ec2-deployed-commit-sha.png)
8. [EC2 Containers Healthy](evidence/task-4/11-ec2-all-containers-healthy.png)
9. [Production Task API](evidence/task-4/12-ec2-task-api-production.png)
10. [Automatic Rollback Success](evidence/task-4/13-automatic-rollback-success.png)

### Live Deployment and Repositories

- [Production Application](http://15.206.89.202)
- [GitHub Actions](https://github.com/Bhabotos/module-10-three-tier-docker-project/actions)
- [Backend Docker Hub](https://hub.docker.com/r/bhabotosdev/three-tier-backend)
- [Frontend Docker Hub](https://hub.docker.com/r/bhabotosdev/three-tier-frontend)

## Conclusion

This project demonstrates a complete three-tier container deployment workflow using Docker, Docker Compose, GitHub Actions, Docker Hub and AWS EC2.

The implementation focuses on optimized container images, non-root execution, persistent database storage, commit-based image tagging, automated deployment and recovery from a failed release.

The result is a more repeatable and traceable application deployment process, with clear evidence of container health and rollback behavior.
