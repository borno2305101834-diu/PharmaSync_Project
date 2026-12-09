FROM maven:3.9-eclipse-temurin-21 AS build
WORKDIR /app
COPY pom.xml .
COPY shared-domain/pom.xml shared-domain/
COPY head-office/pom.xml head-office/
COPY branch-pos/pom.xml branch-pos/
COPY shared-domain/src shared-domain/src
COPY head-office/src head-office/src
RUN mvn -pl head-office -am package -DskipTests

FROM eclipse-temurin:21-jre-alpine
WORKDIR /app
COPY --from=build /app/head-office/target/*.jar app.jar
EXPOSE 8080
ENTRYPOINT ["java", "-jar", "app.jar"]
