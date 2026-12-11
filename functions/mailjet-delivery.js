function mailjetDelivery({apiKey, secretKey, sender, fetchMail = fetch}) {
    const authorization = 'Basic ' + Buffer.from(apiKey + ':' + secretKey).toString('base64');
    return async ({to, message}, id) => {
        try {
            const response = await fetchMail('https://api.mailjet.com/v3.1/send', {
                method: 'POST',
                headers: {Authorization: authorization, 'Content-Type': 'application/json'},
                signal: AbortSignal.timeout(10000),
                body: JSON.stringify({Messages: [{
                    From: {Email: sender, Name: 'LakbayPanahon'},
                    To: to.map(Email => ({Email})),
                    Subject: message.subject,
                    TextPart: message.text,
                    HTMLPart: message.html,
                    TrackClicks: 'disabled',
                    TrackOpens: 'disabled',
                    CustomID: id
                }]})
            });
            if (response.ok && (await response.json()).Messages?.[0]?.Status === 'success') return 'sent';
            if (response.status >= 400 && response.status < 500) return 'rejected';
        } catch {
            // The provider can accept a message before the response is lost.
        }
        return 'unconfirmed';
    };
}

module.exports = {mailjetDelivery};
