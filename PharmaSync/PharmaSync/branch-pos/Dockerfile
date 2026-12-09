FROM maven:3.9-eclipse-temurin-21 AS build
WORKDIR /app
COPY pom.xml .
COPY shared-domain/pom.xml shared-domain/
COPY head-office/pom.xml head-office/
COPY branch-pos/pom.xml branch-pos/
COPY shared-domain/src shared-domain/src
COPY branch-pos/src branch-pos/src
RUN mvn -pl branch-pos -am package -DskipTests

FROM eclipse-temurin:21-jre-alpine
WORKDIR /app
COPY --from=build /app/branch-pos/target/*.jar app.jar
EXPOSE 8081
ENTRYPOINT ["java", "-jar", "app.jar"]
