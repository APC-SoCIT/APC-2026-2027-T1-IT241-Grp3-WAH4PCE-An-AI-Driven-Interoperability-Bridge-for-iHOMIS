FROM golang:1.22-alpine AS builder
WORKDIR /app

COPY go.mod ./
COPY main.go ./

RUN CGO_ENABLED=0 GOOS=linux go build -ldflags="-s -w" -o /go-mapper .

FROM alpine:3.20
RUN apk add --no-cache ca-certificates wget \
  && adduser -D -u 1001 gomapper

WORKDIR /app
COPY --from=builder /go-mapper ./go-mapper

USER gomapper
ENV GO_MAPPER_PORT=4000
EXPOSE 4000

CMD ["./go-mapper"]
