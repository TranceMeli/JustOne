using System.Net;
using System.Net.Http.Json;
using JustOne.Models;
using JustOne.Tests.Infrastructure;
using static JustOne.Models.PostModels;

namespace JustOne.Tests;

// A user's own privacy defaults (SettingsController) and how they feed back into comments
// and the guestbook.
[AllureParentSuite("Backend")]
[AllureFeature("Safety and privacy")]
[AllureSeverity(SeverityLevel.normal)]
public class SettingsTests(JustOneFactory factory) : IClassFixture<JustOneFactory>
{
    private async Task<int> CreatePostAsync(HttpClient client) =>
        (await (await client.PostAsync("/api/posts", ApiHelpers.TextForm("Something to react to"))).Content.ReadFromJsonAsync<PostResponse>())!.Id;

    [Fact]
    public async Task New_accounts_default_to_the_pre_existing_open_behaviour()
    {
        var (client, _) = await ApiHelpers.NewUserAsync(factory);

        var settings = await client.GetFromJsonAsync<PrivacySettingsResponse>("/api/settings/privacy");

        Assert.True(settings!.AllowComments);
        Assert.True(settings.GuestbookVisible);
    }

    [Fact]
    public async Task Settings_can_be_updated_and_are_returned_afterwards()
    {
        var (client, _) = await ApiHelpers.NewUserAsync(factory);

        var update = await client.PutAsJsonAsync("/api/settings/privacy", new UpdatePrivacySettingsRequest(false, false));
        var after = await client.GetFromJsonAsync<PrivacySettingsResponse>("/api/settings/privacy");

        Assert.Equal(HttpStatusCode.OK, update.StatusCode);
        Assert.False(after!.AllowComments);
        Assert.False(after.GuestbookVisible);
    }

    [Fact]
    public async Task Turning_off_comments_forbids_everyone_but_the_owner()
    {
        var (owner, _) = await ApiHelpers.NewUserAsync(factory, "Owner");
        var (stranger, _) = await ApiHelpers.NewUserAsync(factory, "Stranger");
        var postId = await CreatePostAsync(owner);

        await owner.PutAsJsonAsync("/api/settings/privacy", new UpdatePrivacySettingsRequest(false, true));
        var strangerAttempt = await stranger.PostAsJsonAsync($"/api/posts/{postId}/comments", new CreateCommentRequest("let me in"));
        var ownerStillCanComment = await owner.PostAsJsonAsync($"/api/posts/{postId}/comments", new CreateCommentRequest("my own post"));

        Assert.Equal(HttpStatusCode.Forbidden, strangerAttempt.StatusCode);
        Assert.Equal(HttpStatusCode.OK, ownerStillCanComment.StatusCode);
    }

    [Fact]
    public async Task A_private_guestbook_only_shows_up_for_its_own_author()
    {
        var (author, _) = await ApiHelpers.NewUserAsync(factory, "Private", "Person");
        var (reader, _) = await ApiHelpers.NewUserAsync(factory, "Reader");
        var message = $"guestbook entry {Guid.NewGuid():N}";

        await author.PutAsJsonAsync("/api/settings/privacy", new UpdatePrivacySettingsRequest(true, false));
        await author.PostAsJsonAsync("/api/guestbook", new CreateGuestbookEntryRequest(message));

        var authorsOwnView = await author.GetFromJsonAsync<GuestbookEntryResponse[]>("/api/guestbook");
        var readerView = await reader.GetFromJsonAsync<GuestbookEntryResponse[]>("/api/guestbook");

        Assert.Contains(authorsOwnView!, e => e.Message == message);
        Assert.DoesNotContain(readerView!, e => e.Message == message);
    }

    [Fact]
    public async Task Settings_endpoints_require_a_token()
    {
        var client = factory.CreateClient();

        var response = await client.GetAsync("/api/settings/privacy");

        Assert.Equal(HttpStatusCode.Unauthorized, response.StatusCode);
    }
}
