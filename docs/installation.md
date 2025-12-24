---
sidebar_position: 2
---

# 설치 가이드

OPA는 다양한 방법으로 설치할 수 있습니다. 운영 환경에 맞는 설치 방법을 선택하세요.

## 바이너리 다운로드

### Linux (x86_64)

```bash
curl -L -o opa https://openpolicyagent.org/downloads/latest/opa_linux_amd64_static
chmod 755 opa
sudo mv opa /usr/local/bin/
```

### Linux (ARM64)

```bash
curl -L -o opa https://openpolicyagent.org/downloads/latest/opa_linux_arm64_static
chmod 755 opa
sudo mv opa /usr/local/bin/
```

### macOS (Apple Silicon)

```bash
curl -L -o opa https://openpolicyagent.org/downloads/latest/opa_darwin_arm64_static
chmod 755 opa
sudo mv opa /usr/local/bin/
```

### macOS (Intel)

```bash
curl -L -o opa https://openpolicyagent.org/downloads/latest/opa_darwin_amd64_static
chmod 755 opa
sudo mv opa /usr/local/bin/
```

### Windows

PowerShell에서 실행:

```powershell
Invoke-WebRequest -Uri "https://openpolicyagent.org/downloads/latest/opa_windows_amd64.exe" -OutFile "opa.exe"
```

## 패키지 매니저

### Homebrew (macOS/Linux)

```bash
brew install opa
```

### Chocolatey (Windows)

```powershell
choco install opa
```

## Docker

```bash
# 최신 버전
docker pull openpolicyagent/opa:latest

# 특정 버전
docker pull openpolicyagent/opa:0.60.0

# 실행
docker run -it openpolicyagent/opa:latest run
```

## Kubernetes

### Helm Chart 설치

```bash
# Helm repo 추가
helm repo add opa https://open-policy-agent.github.io/kube-mgmt/charts
helm repo update

# OPA 설치 (kube-mgmt와 함께)
helm install opa opa/opa-kube-mgmt \
  --namespace opa-system \
  --create-namespace
```

### Gatekeeper 설치 (Kubernetes용 권장)

```bash
kubectl apply -f https://raw.githubusercontent.com/open-policy-agent/gatekeeper/release-3.14/deploy/gatekeeper.yaml
```

## 설치 확인

설치가 완료되면 버전을 확인합니다:

```bash
opa version
```

출력 예시:
```
Version: 0.60.0
Build Commit: abc1234
Build Timestamp: 2024-01-15T12:00:00Z
Build Hostname: build-server
Go Version: go1.21.5
Platform: linux/amd64
WebAssembly: available
```

## 기본 명령어

### REPL 모드

대화형으로 Rego를 테스트할 수 있습니다:

```bash
opa run
```

```
OPA 0.60.0 (commit abc1234, built at 2024-01-15T12:00:00Z)

Run 'help' to see a list of commands and check for updates.

> 1 + 1
2
> data
{}
> exit
```

### 서버 모드

REST API 서버로 실행:

```bash
# 기본 실행
opa run --server

# 포트 지정
opa run --server --addr :8181

# 정책 파일과 함께 실행
opa run --server ./policies/
```

### 정책 평가

```bash
# 파일에서 정책 평가
opa eval -i input.json -d policy.rego "data.example.allow"

# 데이터와 함께 평가
opa eval -i input.json -d policy.rego -d data.json "data.example.allow"
```

### 정책 테스트

```bash
# 테스트 실행
opa test ./policies/

# 상세 출력
opa test -v ./policies/

# 커버리지 포함
opa test --coverage ./policies/
```

### 정책 포맷팅

```bash
# 포맷팅된 결과 출력
opa fmt policy.rego

# 파일 직접 수정
opa fmt -w policy.rego
```

### 정책 검증

```bash
# 문법 검사
opa check policy.rego

# 엄격 모드
opa check --strict policy.rego
```

## 다음 단계

설치가 완료되었으면 [Rego 기본 문법](./category/rego-언어)을 배워보세요.
