FROM maven:3.9-eclipse-temurin-21 AS build
WORKDIR /src
COPY pom.xml .
COPY src src
RUN mvn -B package
FROM eclipse-temurin:21-jre-jammy
RUN apt-get update && apt-get install -y curl && mkdir /logs && chown 10001 /logs
COPY --from=build /src/target/observer-1.jar /app.jar
USER 10001
ENTRYPOINT ["java","-XX:MaxRAMPercentage=55","-jar","/app.jar"]
