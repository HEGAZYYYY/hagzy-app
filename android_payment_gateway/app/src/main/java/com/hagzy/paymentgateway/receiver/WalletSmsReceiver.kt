package com.hagzy.paymentgateway.receiver

import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.provider.Telephony
import android.util.Log
import com.hagzy.paymentgateway.network.PaymentEventPipeline
import com.hagzy.paymentgateway.util.PaymentTextParser
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.launch

class WalletSmsReceiver : BroadcastReceiver() {

    private val receiverScope = CoroutineScope(Dispatchers.IO + SupervisorJob())

    override fun onReceive(context: Context, intent: Intent) {
        if (intent.action != Telephony.Sms.Intents.SMS_RECEIVED_ACTION) return

        val messages = Telephony.Sms.Intents.getMessagesFromIntent(intent)
        if (messages.isNullOrEmpty()) return

        val sender = messages[0].displayOriginatingAddress.orEmpty()
        val fullBody = messages.joinToString("") { it.displayMessageBody.orEmpty() }
        val timestamp = messages[0].timestampMillis

        Log.d(TAG, "Incoming SMS from [$sender]: $fullBody")

        if (!isWalletSenderOrContent(sender, fullBody)) {
            Log.d(TAG, "SMS ignored: Not a recognized wallet sender.")
            return
        }

        val event = PaymentTextParser.parseWalletSms(fullBody, timestamp)
        if (event == null) {
            Log.w(TAG, "Wallet SMS did not match extraction pattern: $fullBody")
            return
        }

        val pendingResult = goAsync()
        receiverScope.launch {
            try {
                PaymentEventPipeline.recordAndDispatch(context.applicationContext, event)
            } finally {
                pendingResult.finish()
            }
        }
    }

    fun parseWalletSms(context: Context, fullBody: String, timestamp: Long) {
        val event = PaymentTextParser.parseWalletSms(fullBody, timestamp)
        if (event != null) {
            receiverScope.launch {
                PaymentEventPipeline.recordAndDispatch(context.applicationContext, event)
            }
        } else {
            Log.w(TAG, "Wallet SMS did not match extraction pattern: $fullBody")
        }
    }

    companion object {
        private const val TAG = "WalletSmsReceiver"

        val WALLET_SENDERS = listOf(
            "VF-Cash",
            "VodafoneCash",
            "Vodafone",
            "OrangeCash",
            "Orange",
            "EtisalatCash",
            "e& money",
            "Etisalat",
            "WE Pay",
            "WEPay",
            "Telecom Egypt"
        )

        fun isWalletSenderOrContent(sender: String, body: String): Boolean {
            val cleanSender = sender.trim()
            if (cleanSender.isEmpty()) return false
            // Reject numeric / personal phone number senders to block SMS spoofing attacks
            val digitsOnly = cleanSender.replace(Regex("[\\s+\\-()]"), "")
            if (digitsOnly.matches(Regex("^\\d+$"))) return false

            val isKnownCarrierSender = WALLET_SENDERS.any { cleanSender.contains(it, ignoreCase = true) }
            if (!isKnownCarrierSender) return false

            val hasTransferSemantics =
                body.contains("استلام", ignoreCase = true) ||
                body.contains("استلمت", ignoreCase = true) ||
                body.contains("تحويل", ignoreCase = true) ||
                body.contains("إيداع", ignoreCase = true) ||
                body.contains("ايداع", ignoreCase = true) ||
                body.contains("received", ignoreCase = true) ||
                body.contains("فودافون كاش", ignoreCase = true) ||
                body.contains("أورنج كاش", ignoreCase = true) ||
                body.contains("اتصالات كاش", ignoreCase = true) ||
                body.contains("WE Pay", ignoreCase = true) ||
                body.contains("vfcash", ignoreCase = true) ||
                body.contains("VF-Cash", ignoreCase = true)

            return hasTransferSemantics
        }
    }
}

