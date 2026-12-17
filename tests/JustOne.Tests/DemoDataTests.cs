using System.Net;
using System.Net.Http.Json;
using JustOne.Data;
using JustOne.Models;
using JustOne.Tests.Infrastructure;
using Microsoft.Extensions.DependencyInjection;
using static JustOne.Models.PostModels;

namespace JustOne.Tests;

// Demo mode: sample users with nearly complete calendars, comments and guestbook entries.
[AllureParentSuite("Backend")]
[AllureFeature("Startup and demo mode")]
[AllureSeverity(SeverityLevel.minor)]
public class DemoDataTests(DemoFactory factory) : IClassFixture<DemoFactory>
{
    private static async Task<CalendarResponse> CalendarAsync(HttpClient client, int year, int month) =>
        (await client.GetFromJsonAsync<CalendarResponse>($"/api/posts/calendar?year={year}&month={month}"))!;

    [Fact]
    public async Task Anna_and_her_three_friends_can_log_in_with_the_demo_password()
    {
        foreach (var email in new[] { ApiHelpers.DemoEmail, "lena@justone.com", "max@justone.com", "sara@justone.com" })
        {
            var login = await ApiHelpers.LoginAsync(factory.CreateClient(), email, ApiHelpers.DemoPassword);

            Assert.Equal(email, login.Email);
            Assert.Contains("User", login.Roles);
        }
    }

    [Fact]
    public async Task The_previous_and_the_current_month_are_filled_except_for_three_missed_days_and_today()
    {
        var anna = await ApiHelpers.LoginClientAsync(factory, ApiHelpers.DemoEmail, ApiHelpers.DemoPassword);
        var today = DateTime.UtcNow.Date;
        var previousMonth = new DateTime(today.Year, today.Month, 1).AddMonths(-1);

        var previous = await CalendarAsync(anna, previousMonth.Year, previousMonth.Month);
        var current = await CalendarAsync(anna, today.Year, today.Month);

        var posted = previous.Days.Count(d => d.HasPost) + current.Days.Count(d => d.HasPost);
        var daysBeforeToday = (today - previousMonth).Days;
        Assert.Equal(daysBeforeToday - 3, posted);
        Assert.False(current.Days.Single(d => d.Day == today.Day).HasPost, "today stays open");
        Assert.Contains(previous.Days.Concat(current.Days), d => d.ImageUrl is not null);
        Assert.Contains(previous.Days.Concat(current.Days), d => d.Text is not null);
    }

    [Fact]
    public async Task Demo_photos_are_copied_to_the_uploads_folder_and_served()
    {
        var anna = await ApiHelpers.LoginClientAsync(factory, ApiHelpers.DemoEmail, ApiHelpers.DemoPassword);
        var today = DateTime.UtcNow.Date;
        var calendar = await CalendarAsync(anna, today.Year, today.Month);
        var imageUrl = calendar.Days.FirstOrDefault(d => d.ImageUrl is not null)?.ImageUrl
            ?? (await CalendarAsync(anna, today.AddMonths(-1).Year, today.AddMonths(-1).Month)).Days.First(d => d.ImageUrl is not null).ImageUrl!;

        var response = await anna.GetAsync(imageUrl);

        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        Assert.StartsWith("image/", response.Content.Headers.ContentType!.MediaType);
        Assert.NotEmpty(Directory.GetFiles(factory.UploadsFolder, "demo-*"));
    }

    [Fact]
    public async Task Friends_comment_on_each_others_posts_and_the_guestbook_has_entries()
    {
        var anna = await ApiHelpers.LoginClientAsync(factory, ApiHelpers.DemoEmail, ApiHelpers.DemoPassword);
        var today = DateTime.UtcNow.Date;
        var calendar = await CalendarAsync(anna, today.Year, today.Month);
        var previous = await CalendarAsync(anna, today.AddMonths(-1).Year, today.AddMonths(-1).Month);

        var commentCounts = new List<int>();
        foreach (var postId in calendar.Days.Concat(previous.Days).Where(d => d.PostId is not null).Select(d => d.PostId!.Value))
        {
            commentCounts.Add((await anna.GetFromJsonAsync<CommentResponse[]>($"/api/posts/{postId}/comments"))!.Length);
        }
        var guestbook = await anna.GetFromJsonAsync<GuestbookEntryResponse[]>("/api/guestbook");

        Assert.Contains(commentCounts, count => count > 0);
        Assert.Contains(commentCounts, count => count == 0);
        Assert.Equal(7, guestbook!.Length);
        Assert.Contains(guestbook, e => e.AuthorName == "Lena H.");
    }

    [Fact]
    public async Task Seeding_a_second_time_changes_nothing()
    {
        var anna = await ApiHelpers.LoginClientAsync(factory, ApiHelpers.DemoEmail, ApiHelpers.DemoPassword);
        var before = await anna.GetFromJsonAsync<GuestbookEntryResponse[]>("/api/guestbook");
        var filesBefore = Directory.GetFiles(factory.UploadsFolder).Length;

        await DemoDataSeeder.SeedAsync(factory.Services);

        var after = await anna.GetFromJsonAsync<GuestbookEntryResponse[]>("/api/guestbook");
        Assert.Equal(before!.Length, after!.Length);
        Assert.Equal(filesBefore, Directory.GetFiles(factory.UploadsFolder).Length);
    }
}

[AllureParentSuite("Backend")]
[AllureFeature("Startup and demo mode")]
[AllureSeverity(SeverityLevel.minor)]
public class DemoDataEdgeCaseTests
{
    [Fact]
    public async Task Without_a_seed_data_folder_the_seeder_skips_itself_and_the_app_still_starts()
    {
        using var factory = new DemoFactoryWithoutSeedData();

        var response = await factory.CreateClient().PostAsJsonAsync("/api/auth/login", new AuthModels.LoginRequest("lena@justone.com", ApiHelpers.DemoPassword));

        Assert.Equal(HttpStatusCode.Unauthorized, response.StatusCode);
        var anna = await ApiHelpers.LoginClientAsync(factory, ApiHelpers.DemoEmail, ApiHelpers.DemoPassword);
        Assert.Empty((await anna.GetFromJsonAsync<GuestbookEntryResponse[]>("/api/guestbook"))!);
    }

    [Fact]
    public async Task The_demo_flag_is_ignored_outside_the_development_environment()
    {
        using var factory = new DemoFlagInProductionFactory();

        var response = await factory.CreateClient().PostAsJsonAsync("/api/auth/login", new AuthModels.LoginRequest("lena@justone.com", ApiHelpers.DemoPassword));

        Assert.Equal(HttpStatusCode.Unauthorized, response.StatusCode);
    }
}
