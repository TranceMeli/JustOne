using System.Net;
using System.Net.Http.Json;
using JustOne.Tests.Infrastructure;

namespace JustOne.Tests;

// Startup wiring in Program.cs: CORS, Swagger, static files and the authentication pipeline.
[AllureParentSuite("Backend")]
[AllureFeature("Startup and demo mode")]
[AllureSeverity(SeverityLevel.normal)]
public class ProgramTests(JustOneFactory factory) : IClassFixture<JustOneFactory>
{
    private static HttpRequestMessage Preflight(string origin) =>
        new(HttpMethod.Options, "/api/posts/calendar")
        {
            Headers = { { "Origin", origin }, { "Access-Control-Request-Method", "GET" }, { "Access-Control-Request-Headers", "authorization,x-timezone" } }
        };

    [Fact]
    public async Task Outside_development_only_the_default_vite_origin_may_call_the_api()
    {
        var client = factory.CreateClient();

        var allowed = await client.SendAsync(Preflight("http://localhost:5173"));
        var otherPort = await client.SendAsync(Preflight("http://localhost:5174"));
        var stranger = await client.SendAsync(Preflight("https://evil.example"));

        Assert.Equal("http://localhost:5173", Assert.Single(allowed.Headers.GetValues("Access-Control-Allow-Origin")));
        Assert.False(otherPort.Headers.Contains("Access-Control-Allow-Origin"));
        Assert.False(stranger.Headers.Contains("Access-Control-Allow-Origin"));
    }

    [Fact]
    public async Task Swagger_is_not_published_outside_development()
    {
        var response = await factory.CreateClient().GetAsync("/swagger/v1/swagger.json");

        Assert.Equal(HttpStatusCode.NotFound, response.StatusCode);
    }

    [Fact]
    public async Task Uploaded_images_are_served_as_static_files_without_a_token()
    {
        var (owner, _) = await ApiHelpers.NewUserAsync(factory);
        var post = await owner.PostAsync("/api/posts", ApiHelpers.ImageForm());
        var imageUrl = (await post.Content.ReadFromJsonAsync<JustOne.Models.PostModels.PostResponse>())!.ImageUrl!;

        var anonymous = await factory.CreateClient().GetAsync(imageUrl);

        Assert.Equal(HttpStatusCode.OK, anonymous.StatusCode);
        Assert.Equal("image/png", anonymous.Content.Headers.ContentType!.MediaType);
        Assert.Equal(ApiHelpers.TinyPng, await anonymous.Content.ReadAsByteArrayAsync());
    }

    [Fact]
    public async Task A_tampered_or_foreign_token_is_rejected()
    {
        var (_, login) = await ApiHelpers.NewUserAsync(factory);
        var tampered = factory.CreateClient();
        ApiHelpers.Authorize(tampered, login.AccessToken[..^3] + "abc");

        var response = await tampered.GetAsync("/api/posts/calendar?year=2026&month=11");

        Assert.Equal(HttpStatusCode.Unauthorized, response.StatusCode);
    }
}

[AllureParentSuite("Backend")]
[AllureFeature("Startup and demo mode")]
[AllureSeverity(SeverityLevel.normal)]
public class DevelopmentStartupTests(DemoFactory factory) : IClassFixture<DemoFactory>
{
    [Fact]
    public async Task In_development_any_localhost_port_may_call_the_api_but_other_hosts_may_not()
    {
        var client = factory.CreateClient();
        HttpRequestMessage Preflight(string origin) => new(HttpMethod.Options, "/api/posts/calendar")
        {
            Headers = { { "Origin", origin }, { "Access-Control-Request-Method", "GET" } }
        };

        var viteMovedPort = await client.SendAsync(Preflight("http://localhost:5175"));
        var loopback = await client.SendAsync(Preflight("http://127.0.0.1:4000"));
        var stranger = await client.SendAsync(Preflight("https://evil.example"));
        var garbage = await client.SendAsync(Preflight("not-a-url"));

        Assert.Equal("http://localhost:5175", Assert.Single(viteMovedPort.Headers.GetValues("Access-Control-Allow-Origin")));
        Assert.True(loopback.Headers.Contains("Access-Control-Allow-Origin"));
        Assert.False(stranger.Headers.Contains("Access-Control-Allow-Origin"));
        Assert.False(garbage.Headers.Contains("Access-Control-Allow-Origin"));
    }

    [Fact]
    public async Task In_development_swagger_describes_the_api_with_a_bearer_scheme()
    {
        var response = await factory.CreateClient().GetAsync("/swagger/v1/swagger.json");
        var json = await response.Content.ReadAsStringAsync();

        Assert.True(response.StatusCode == HttpStatusCode.OK, json);
        Assert.Contains("/api/posts/calendar", json);
        Assert.Contains("\"Bearer\"", json);
    }
}
