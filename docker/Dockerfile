ARG DATABUCKET_JAR_PATH
FROM amazoncorretto:17

# extra JDBC drivers (e.g. the AWS Advanced JDBC Wrapper): their jars mounted or copied into /app/drivers
# are loaded by the jar's launcher (empty by default); see the wiki, Installation - Additional JDBC drivers
RUN mkdir -p /app/drivers
ENV LOADER_PATH=/app/drivers

USER 1000
WORKDIR /app

COPY ./build/libs/databucket-server-*.jar app.jar
EXPOSE 8080

CMD ["java", "-jar", "app.jar"]
