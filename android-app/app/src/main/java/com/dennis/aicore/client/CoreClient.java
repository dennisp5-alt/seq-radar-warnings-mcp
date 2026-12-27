package com.dennis.aicore.client;

import android.content.*;
import android.os.*;
import com.dennis.aicore.CompanionContract;
import static com.dennis.aicore.CompanionContract.*;

/** Copy with CompanionContract into a companion Android app. Call on its main thread.
 * Keep bound while requests are outstanding; callbacks are delivered on main looper.
 * Pairing code stays in memory. No automatic execution of model proposals.
 */
public final class CoreClient implements AutoCloseable {
    public interface Listener {
        void onConnection(boolean connected);
        void onReply(int requestId,int responseType,Bundle result);
    }
    private final Context context;
    private final Listener listener;
    private final String token;
    private boolean bound,closed;
    private Messenger service;
    private int sequence;
    private final Messenger receiver;
    private final ServiceConnection connection=new ServiceConnection(){
        public void onServiceConnected(ComponentName name,IBinder binder){if(closed)return;service=new Messenger(binder);listener.onConnection(true);}
        public void onServiceDisconnected(ComponentName name){service=null;if(!closed)listener.onConnection(false);}
        public void onBindingDied(ComponentName name){onServiceDisconnected(name);}
        public void onNullBinding(ComponentName name){onServiceDisconnected(name);}
    };
    public CoreClient(Context c,String pairingToken,Listener l){
        if(pairingToken==null||!pairingToken.matches("[0-9a-fA-F]{48}"))throw new IllegalArgumentException("Enter the private pairing code.");
        context=c.getApplicationContext();token=pairingToken.trim().toLowerCase(java.util.Locale.ROOT);listener=l;
        receiver=new Messenger(new Handler(Looper.getMainLooper()){
            @Override public void handleMessage(Message m){if(!closed)listener.onReply(m.arg1,m.what,new Bundle(m.getData()));}
        });
    }
    public boolean connect(){
        if(closed)throw new IllegalStateException("Client closed");
        if(bound)return true;
        bound=context.bindService(new Intent().setComponent(new ComponentName(CompanionContract.PACKAGE,SERVICE)),connection,Context.BIND_AUTO_CREATE);
        return bound;
    }
    public int ping()throws RemoteException{return submit(PING,new Bundle());}
    public int calculate(String operation,String measurementJson)throws RemoteException {
        Bundle b=new Bundle();b.putString("operation",operation);b.putString("measurements",measurementJson);return submit(CALCULATE,b);
    }
    public int run(String profile,String model,String prompt,int output,byte[] jpeg,String typedMeasurements)throws RemoteException {
        Bundle b=new Bundle();b.putString("profile",profile);b.putString("model",model);b.putString("prompt",prompt);b.putInt("output",output);b.putBoolean("fallback",true);
        if(jpeg!=null)b.putByteArray("jpeg",jpeg);
        if(typedMeasurements!=null)b.putString("measurements",typedMeasurements);
        return submit(RUN,b);
    }
    private int submit(int type,Bundle data)throws RemoteException{int id=++sequence;send(type,id,data);return id;}
    public void cancel(int id)throws RemoteException{send(CANCEL,id,new Bundle());}
    private void send(int type,int id,Bundle data)throws RemoteException{
        if(service==null||closed)throw new IllegalStateException("AI Core not connected");
        Message m=Message.obtain(null,type);m.arg1=id;m.replyTo=receiver;data.putInt("version",VERSION);data.putString("token",token);m.setData(data);service.send(m);
    }
    @Override public void close(){if(closed)return;closed=true;service=null;if(bound){context.unbindService(connection);bound=false;}}
}
