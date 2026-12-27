package com.managepro.app

import com.google.firebase.messaging.FirebaseMessagingService
import com.google.firebase.messaging.RemoteMessage

/** Application fermée ou en arrière-plan : Android affiche la notification seul. À l'écran : le site affiche déjà le message. */
class PushService : FirebaseMessagingService() {
    override fun onNewToken(token: String) = Push.send(applicationContext, token)
    override fun onMessageReceived(message: RemoteMessage) {}
}
